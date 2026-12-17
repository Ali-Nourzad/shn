import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, qi, DATA_DIR, ROOT } from './db.mjs';
import { HttpError, readJson, send, rateLimit, ip } from './util.mjs';
import { writeFileSafe } from './storage.mjs';

let token = null;
export function setupToken() {
  if (token) return token;
  if (process.env.SETUP_TOKEN) return (token = process.env.SETUP_TOKEN);
  const f = path.join(DATA_DIR, 'setup-token.txt');
  try { token = fs.readFileSync(f, 'utf8').trim(); } catch {}
  if (!token) { token = crypto.randomBytes(9).toString('hex'); fs.writeFileSync(f, token, { mode: 0o600 }); }
  return token;
}
export async function needsSetup() {
  const r = await db.query('select exists(select 1 from auth.users) u');
  return !r.rows[0].u;
}

const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const MEDIA_RE = /https?:\/\/[^\s"'<>)]*?(?:\/sb)?\/storage\/v1\//g;

function rewrite(v) {
  if (typeof v === 'string') return v.replace(MEDIA_RE, '/storage/v1/');
  if (Array.isArray(v)) return v.map(rewrite);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = rewrite(v[k]); return o; }
  return v;
}

export async function importExport(data) {
  if (!data || typeof data !== 'object' || !data.tables) throw new HttpError(400, 'فایل خروجی معتبر نیست');
  const order = ['auth.users', 'auth.identities', 'storage.buckets', 'storage.objects'];
  const names = Object.keys(data.tables);
  const rest = names.filter((n) => !order.includes(n));
  const log = [];
  await db.transaction(async (tx) => {
    await tx.exec("set local session_replication_role = replica");
    for (const full of [...order, ...rest]) {
      let rows = data.tables[full];
      if (!Array.isArray(rows) || !rows.length) continue;
      const [schema, table] = full.split('.');
      if (!['public', 'auth', 'storage'].includes(schema) || table === '__meta') continue;
      const exists = await tx.query('select to_regclass($1) r', [qi(schema) + '.' + qi(table)]);
      if (!exists.rows[0].r) { log.push('رد شد (جدول وجود ندارد): ' + full); continue; }
      const cols = (await tx.query('select column_name c from information_schema.columns where table_schema = $1 and table_name = $2', [schema, table])).rows.map((r) => r.c);
      const keys = Object.keys(rows[0] || {}).filter((k) => cols.includes(k));
      rows = rows.map((r) => { const o = {}; for (const k of keys) o[k] = r[k]; return o; });
      if (schema === 'public' && (table === 'pages' || table === 'messages')) rows = rows.map(rewrite);
      const cl = keys.map(qi).join(', ');
      for (let i = 0; i < rows.length; i += 200) {
        await tx.query(`insert into ${qi(schema)}.${qi(table)} (${cl}) select ${cl} from json_populate_recordset(null::${qi(schema)}.${qi(table)}, $1::json) on conflict do nothing`, [JSON.stringify(rows.slice(i, i + 200))]);
      }
      log.push(`${full}: ${rows.length} ردیف`);
    }
  });
  return log;
}

export async function handleSetup(req, res, url) {
  const p = url.pathname;
  if (p === '/setup' || p === '/setup/') {
    const html = fs.readFileSync(path.join(ROOT, 'public', 'setup.html'));
    return send(res, 200, html, { 'Content-Type': 'text/html; charset=utf-8' });
  }
  if (!rateLimit('setup:' + ip(req), 30, 10 * 60_000)) throw new HttpError(429, 'تعداد تلاش زیاد است');
  if (!(await needsSetup())) throw new HttpError(403, 'راه‌اندازی قبلاً انجام شده است');
  const body = await readJson(req, 300 * 1024 * 1024);
  if (!eq(body.token || '', setupToken())) throw new HttpError(403, 'کد راه‌اندازی درست نیست');
  if (p === '/setup/api/status') return send(res, 200, { ok: true });
  if (p === '/setup/api/root') {
    const code = String(body.code || '').trim();
    if (code.length < 8) throw new HttpError(400, 'کد باید حداقل ۸ کاراکتر باشد');
    await db.query('select public.create_root($1, $2)', ['مدیر اصلی', code]);
    return send(res, 200, { ok: true, code: code.toUpperCase() });
  }
  if (p === '/setup/api/import') {
    const log = await importExport(body.data);
    return send(res, 200, { ok: true, log });
  }
  throw new HttpError(404, 'not found');
}
