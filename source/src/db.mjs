import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
export const STORAGE_DIR = path.join(DATA_DIR, 'storage');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
export let db = null;

export async function openDb(log = console.log) {
  for (const d of [DATA_DIR, STORAGE_DIR, BACKUP_DIR]) fs.mkdirSync(d, { recursive: true });
  db = new PGlite(path.join(DATA_DIR, 'pgdata'), { extensions: { pgcrypto } });
  await db.waitReady;
  const has = (await db.query("select to_regclass('auth.users') is not null as ok")).rows[0].ok;
  if (!has) {
    log('[db] اولین اجرا: ساخت زیرساخت دیتابیس…');
    await db.exec(fs.readFileSync(path.join(here, 'bootstrap.sql'), 'utf8'));
  }
  await applySchema(log);
  return db;
}

/* schema.sql را فقط وقتی تغییر کرده باشد دوباره اجرا می‌کند (فایل بی‌خطر برای اجرای تکراری است) */
export async function applySchema(log = console.log) {
  const file = path.join(ROOT, 'schema', 'schema.sql');
  const sql = fs.readFileSync(file, 'utf8');
  const h = crypto.createHash('sha256').update(sql).digest('hex');
  const cur = (await db.query("select v from public.__meta where k = 'schema_hash'")).rows[0];
  if (cur && cur.v === h) return false;
  log('[db] اجرای schema.sql …');
  await db.exec(sql);
  await db.query("insert into public.__meta (k, v) values ('schema_hash', $1) on conflict (k) do update set v = excluded.v", [h]);
  invalidateCatalog();
  return true;
}

/* اجرای یک کار با نقش anon / authenticated و claims شبیه PostgREST (RLS اعمال می‌شود) */
export async function asRole(claims, fn) {
  return db.transaction(async (tx) => {
    const role = claims && claims.sub ? 'authenticated' : 'anon';
    await tx.exec('set local role ' + role);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true), set_config('request.jwt.claims', $3, true)",
      [(claims && claims.sub) || '', role, JSON.stringify(claims || {})]);
    return fn(tx);
  });
}

/* ---------- کاتالوگ (جدول‌ها، ستون‌ها، توابع) ---------- */
let catalog = null;
export function invalidateCatalog() { catalog = null; }
export async function getCatalog() {
  if (catalog) return catalog;
  const tables = {};
  const cols = await db.query("select table_name, column_name from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position");
  for (const r of cols.rows) (tables[r.table_name] ||= []).push(r.column_name);
  const fns = {};
  const pr = await db.query(`select p.proname name, p.proargnames argnames,
      array(select format_type(t, null) from unnest(p.proargtypes::oid[]) with ordinality u(t, o) order by o) argtypes,
      format_type(p.prorettype, null) ret, p.proretset retset
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f'`);
  for (const r of pr.rows) (fns[r.name] ||= []).push({ argnames: r.argnames || [], argtypes: r.argtypes || [], ret: r.ret, retset: r.retset });
  catalog = { tables, fns };
  return catalog;
}

export const qi = (s) => '"' + String(s).replace(/"/g, '""') + '"';

/* تبدیل مقدارهای pg به JSON امن */
export function jsonSafe(v) {
  return JSON.stringify(v, (k, x) => {
    if (typeof x === 'bigint') return Number.isSafeInteger(Number(x)) ? Number(x) : x.toString();
    if (x instanceof Uint8Array) return '\\x' + Buffer.from(x).toString('hex');
    return x;
  });
}
