import fs from 'node:fs';
import path from 'node:path';
import { db, asRole, qi, DATA_DIR, STORAGE_DIR, BACKUP_DIR } from './db.mjs';
import { HttpError, readJson, readBody, send, claimsOf } from './util.mjs';
import { filePath, serveFile, writeFileSafe, mimeOf } from './storage.mjs';

const started = Date.now();
const SCHEMAS_ROOT = ['public', 'auth', 'storage'];
const HIDE_OWNER = new Set(['__meta']);

async function who(req, url) {
  const c = claimsOf(req, url);
  if (!c) throw new HttpError(401, 'نیاز به ورود');
  const r = await db.query("select id, email, first_name, last_name, is_root, is_owner from public.profiles where id = $1 and role = 'employee' and status = 'active'", [c.sub]);
  const p = r.rows[0];
  if (!p || !(p.is_root || p.is_owner)) throw new HttpError(403, 'این بخش فقط برای مدیر اصلی و کارمند اصلی است');
  return { claims: c, role: p.is_root ? 'root' : 'owner', profile: p };
}
const needRoot = (w) => { if (w.role !== 'root') throw new HttpError(403, 'فقط مدیر اصلی اجازه‌ی این کار را دارد'); };

async function tableMeta(w) {
  const schemas = w.role === 'root' ? SCHEMAS_ROOT : ['public'];
  const cols = await db.query(`select c.table_schema s, c.table_name t, c.column_name n,
      case when c.data_type = 'ARRAY' then ltrim(c.udt_name, '_') || '[]' when c.data_type = 'USER-DEFINED' then c.udt_name else c.data_type end ty,
      c.is_nullable = 'YES' nullable, c.column_default def
    from information_schema.columns c join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = any($1) order by c.table_schema, c.table_name, c.ordinal_position`, [schemas]);
  const pks = await db.query(`select n.nspname s, c.relname t, a.attname a from pg_index i join pg_class c on c.oid = i.indrelid join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum = any(i.indkey) where i.indisprimary and n.nspname = any($1)`, [schemas]);
  const pkSet = {};
  for (const r of pks.rows) (pkSet[r.s + '.' + r.t] ||= []).push(r.a);
  const map = {};
  for (const r of cols.rows) {
    if (r.s === 'public' && HIDE_OWNER.has(r.t)) continue;
    const k = r.s + '.' + r.t;
    const m = (map[k] ||= { schema: r.s, name: r.t, columns: [], pk: pkSet[k] || [] });
    m.columns.push({ name: r.n, type: r.ty, nullable: r.nullable, default: r.def, pk: (pkSet[k] || []).includes(r.n) });
  }
  const list = Object.values(map);
  for (const t of list) {
    try {
      t.rows = Number(await countOf(w, t.schema, t.name));
      t.size = (await db.query('select pg_size_pretty(pg_total_relation_size($1::regclass)) s', [qi(t.schema) + '.' + qi(t.name)])).rows[0].s;
    } catch { t.rows = 0; t.size = '-'; }
  }
  return list;
}
async function countOf(w, schema, table) {
  const sql = `select count(*)::int c from ${qi(schema)}.${qi(table)}`;
  if (w.role === 'root') return (await db.query(sql)).rows[0].c;
  return asRole(w.claims, async (tx) => (await tx.query(sql)).rows[0].c);
}

async function validTable(w, schema, table) {
  const ms = await tableMeta0(w);
  const t = ms.find((x) => x.schema === schema && x.name === table);
  if (!t) throw new HttpError(404, 'جدول پیدا نشد');
  return t;
}
async function tableMeta0(w) {
  const schemas = w.role === 'root' ? SCHEMAS_ROOT : ['public'];
  const cols = await db.query(`select c.table_schema s, c.table_name t, c.column_name n,
      case when c.data_type = 'ARRAY' then ltrim(c.udt_name, '_') || '[]' when c.data_type = 'USER-DEFINED' then c.udt_name else c.data_type end ty
    from information_schema.columns c join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = any($1) order by c.table_schema, c.table_name, c.ordinal_position`, [schemas]);
  const map = {};
  for (const r of cols.rows) { if (r.s === 'public' && HIDE_OWNER.has(r.t)) continue; (map[r.s + '.' + r.t] ||= { schema: r.s, name: r.t, cols: {} }).cols[r.n] = r.ty; }
  return Object.values(map);
}

async function run(w, fn) {
  try {
    if (w.role === 'root') return await db.transaction(fn);
    return await asRole(w.claims, fn);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, e.message, { error: e.message, position: e.position ? Number(e.position) : undefined });
  }
}

function pkWhere(t, pk, params) {
  const ks = Object.keys(pk || {});
  if (!ks.length) throw new HttpError(400, 'کلید اصلی مشخص نیست');
  return ks.map((k) => {
    if (!(k in t.cols)) throw new HttpError(400, 'ستون نامعتبر: ' + k);
    params.push(pk[k] === null ? null : String(pk[k]));
    return `${qi(k)}::text = $${params.length}`;
  }).join(' and ');
}

export async function dumpAll() {
  const out = { version: 1, created_at: new Date().toISOString(), tables: {} };
  const tabs = (await db.query("select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name <> '__meta' order by 1")).rows;
  for (const { t } of tabs) out.tables['public.' + t] = (await db.query(`select * from public.${qi(t)}`)).rows;
  out.tables['auth.users'] = (await db.query('select * from auth.users')).rows;
  out.tables['auth.identities'] = (await db.query('select * from auth.identities')).rows;
  out.tables['storage.buckets'] = (await db.query('select * from storage.buckets')).rows;
  out.tables['storage.objects'] = (await db.query('select * from storage.objects')).rows;
  return out;
}

export async function makeBackup(tag = 'manual') {
  const blob = await db.dumpDataDir('gzip');
  const name = `shn-${tag}-${new Date().toISOString().replace(/[:.]/g, '-')}.tar.gz`;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.writeFileSync(path.join(BACKUP_DIR, name), Buffer.from(await blob.arrayBuffer()));
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.tar.gz')).sort();
  while (files.length > 7) { try { fs.unlinkSync(path.join(BACKUP_DIR, files.shift())); } catch {} }
  return name;
}
function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.tar.gz')).map((f) => {
    const st = fs.statSync(path.join(BACKUP_DIR, f));
    return { name: f, size: st.size, created_at: st.mtime.toISOString() };
  });
}
function dirSize(d) { let n = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size; } } catch {} return n; }
const pretty = (n) => n > 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n > 1e3 ? (n / 1e3).toFixed(1) + ' KB' : n + ' B';

export async function handleStudio(req, res, url) {
  const p = url.pathname.replace(/^\/studio\/api\/?/, '');
  const w = await who(req, url);
  const m = req.method;

  if (p === 'me') {
    const pr = w.profile;
    return send(res, 200, { role: w.role, id: pr.id, name: [pr.first_name, pr.last_name].filter(Boolean).join(' ') || 'مدیر', readonly: w.role !== 'root' });
  }
  if (p === 'tables') return send(res, 200, await tableMeta(w));

  if (p === 'info') {
    const c = async (sql) => Number((await db.query(sql)).rows[0].c);
    const data = {
      dbSize: (await db.query("select pg_size_pretty(pg_database_size(current_database())) s")).rows[0].s,
      storageSize: pretty(dirSize(STORAGE_DIR)),
      counts: { users: await c('select count(*)::int c from public.profiles'), pages: await c('select count(*)::int c from public.pages'),
        messages: await c('select count(*)::int c from public.messages'), files: await c('select count(*)::int c from storage.objects') },
      version: (await db.query('select version() v')).rows[0].v,
      nodeVersion: process.version, uptimeSec: Math.floor((Date.now() - started) / 1000),
    };
    if (w.role === 'root') { data.dataDir = DATA_DIR; data.backups = listBackups(); }
    else data.counts = { ...data.counts, users: await asRole(w.claims, async (tx) => (await tx.query('select count(*)::int c from public.profiles')).rows[0].c) };
    return send(res, 200, data);
  }

  if (p === 'rows' && m === 'POST') {
    const b = await readJson(req, 2_000_000);
    const t = await validTable(w, b.schema, b.table);
    const params = [], where = [];
    for (const f of b.filters || []) {
      if (!(f.col in t.cols)) throw new HttpError(400, 'ستون نامعتبر: ' + f.col);
      const c = qi(f.col);
      if (f.op === 'isnull') where.push(`${c} is null`);
      else if (f.op === 'notnull') where.push(`${c} is not null`);
      else if (f.op === 'like') { params.push(String(f.val)); where.push(`${c}::text ilike $${params.length}`); }
      else {
        const op = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[f.op];
        if (!op) throw new HttpError(400, 'عملگر نامعتبر');
        params.push(String(f.val)); where.push(`${c}::text ${op === '=' || op === '<>' ? op : op} $${params.length}`);
        if (!['=', '<>'].includes(op)) where[where.length - 1] = `${c} ${op} $${params.length}::${t.cols[f.col]}`;
      }
    }
    if (b.search) {
      params.push('%' + String(b.search) + '%');
      where.push('(' + Object.keys(t.cols).map((k) => `${qi(k)}::text ilike $${params.length}`).join(' or ') + ')');
    }
    const w2 = where.length ? ' where ' + where.join(' and ') : '';
    const ps = Math.min(Math.max(+b.pageSize || 50, 1), 500), pg = Math.max(+b.page || 1, 1);
    let ord = '';
    if (b.sort && b.sort.col in t.cols) ord = ` order by ${qi(b.sort.col)} ${b.sort.dir === 'desc' ? 'desc' : 'asc'} nulls last`;
    const from = `${qi(t.schema)}.${qi(t.name)}`;
    const out = await run(w, async (tx) => {
      const total = (await tx.query(`select count(*)::int c from ${from}${w2}`, params)).rows[0].c;
      const rows = (await tx.query(`select * from ${from}${w2}${ord} limit ${ps} offset ${(pg - 1) * ps}`, params)).rows;
      return { rows, total };
    });
    return send(res, 200, out);
  }

  if (p === 'row/insert' || p === 'row/update' || p === 'row/delete') {
    needRoot(w);
    const b = await readJson(req, 30_000_000);
    const t = await validTable(w, b.schema, b.table);
    const from = `${qi(t.schema)}.${qi(t.name)}`;
    const params = [];
    if (p === 'row/insert') {
      const row = b.row || {};
      const ks = Object.keys(row).filter((k) => k in t.cols);
      if (!ks.length) { const r = await run(w, (tx) => tx.query(`insert into ${from} default values returning *`)); return send(res, 200, { row: r.rows[0] }); }
      params.push(JSON.stringify(row));
      const cl = ks.map(qi).join(', ');
      const r = await run(w, (tx) => tx.query(`insert into ${from} (${cl}) select ${cl} from json_populate_record(null::${from}, $1::json) returning *`, params));
      return send(res, 200, { row: r.rows[0] });
    }
    if (p === 'row/update') {
      const ch = b.changes || {}; const ks = Object.keys(ch);
      if (!ks.length) return send(res, 200, {});
      for (const k of ks) if (!(k in t.cols)) throw new HttpError(400, 'ستون نامعتبر: ' + k);
      params.push(JSON.stringify(ch));
      const set = ks.map((k) => `${qi(k)} = (json_populate_record(null::${from}, $1::json)).${qi(k)}`).join(', ');
      const wh = pkWhere(t, b.pk, params);
      const r = await run(w, (tx) => tx.query(`update ${from} set ${set} where ${wh} returning *`, params));
      if (!r.rows.length) throw new HttpError(404, 'ردیف پیدا نشد');
      return send(res, 200, { row: r.rows[0] });
    }
    const wh = pkWhere(t, b.pk, params);
    await run(w, (tx) => tx.query(`delete from ${from} where ${wh}`, params));
    return send(res, 200, { ok: true });
  }

  if (p === 'sql' && m === 'POST') {
    needRoot(w);
    const b = await readJson(req, 5_000_000);
    const q = String(b.query || '').trim();
    if (!q) throw new HttpError(400, 'کوئری خالی است');
    const t0 = Date.now();
    try {
      const rs = await db.exec(q);
      const r = rs[rs.length - 1] || { rows: [], fields: [] };
      return send(res, 200, { rows: r.rows, fields: (r.fields || []).map((f) => f.name), rowCount: r.rows.length || r.affectedRows || 0, command: r.fields && r.fields.length ? 'SELECT' : 'OK', ms: Date.now() - t0 });
    } catch (e) {
      return send(res, 200, { error: e.message, position: e.position ? Number(e.position) : undefined });
    }
  }

  if (p === 'storage' && m === 'GET') {
    const buckets = [];
    const run2 = (sql, pr) => run(w, async (tx) => (await tx.query(sql, pr)).rows);
    const bs = await db.query('select id, public from storage.buckets order by id');
    for (const b of bs.rows) {
      const st = (await db.query("select count(*)::int c, coalesce(sum((metadata->>'size')::bigint),0)::bigint s from storage.objects where bucket_id = $1", [b.id])).rows[0];
      buckets.push({ id: b.id, public: b.public, count: st.c, bytes: Number(st.s) });
    }
    const bucket = url.searchParams.get('bucket') || (buckets[0] && buckets[0].id);
    let objects = [];
    if (bucket) objects = (await run2("select name, (metadata->>'size')::bigint size, metadata->>'mimetype' mime, created_at from storage.objects where bucket_id = $1 order by name limit 5000", [bucket])).map((o) => ({ ...o, size: Number(o.size) }));
    return send(res, 200, { buckets, objects });
  }
  if (p === 'storage/file' && m === 'GET') {
    const bucket = url.searchParams.get('bucket'), name = url.searchParams.get('name');
    const ok = await run(w, async (tx) => (await tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, name])).rows.length);
    if (!ok) throw new HttpError(404, 'فایل پیدا نشد');
    return serveFile(req, res, filePath(bucket, name), name, { download: url.searchParams.get('download') === '1' });
  }
  if (p === 'storage/upload' && m === 'POST') {
    needRoot(w);
    const ct = req.headers['content-type'] || '';
    const raw = await readBody(req, (+process.env.MAX_UPLOAD_MB || 600) * 1024 * 1024);
    const fd = await new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: raw }).formData();
    const bucket = String(fd.get('bucket') || ''); let name = String(fd.get('path') || '').replace(/^\/+/, '');
    const f = fd.get('file');
    if (!bucket || !f || typeof f === 'string') throw new HttpError(400, 'فایل یا سطل مشخص نیست');
    if (!name || name.endsWith('/')) name += f.name;
    const b = await db.query('select 1 from storage.buckets where id = $1', [bucket]);
    if (!b.rows.length) await db.query('insert into storage.buckets (id, name, public) values ($1, $1, false)', [bucket]);
    const buf = Buffer.from(await f.arrayBuffer());
    writeFileSafe(bucket, name, buf);
    await db.query(`insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3::jsonb)
      on conflict (bucket_id, name) do update set metadata = excluded.metadata, updated_at = now()`, [bucket, name, JSON.stringify({ size: buf.length, mimetype: mimeOf(name) })]);
    return send(res, 200, { ok: true, path: name });
  }
  if (p === 'storage/delete' && m === 'POST') {
    needRoot(w);
    const b = await readJson(req, 100_000);
    await db.query('delete from storage.objects where bucket_id = $1 and name = $2', [b.bucket, b.name]);
    try { fs.unlinkSync(filePath(b.bucket, b.name)); } catch {}
    return send(res, 200, { ok: true });
  }

  if (p === 'backup' && m === 'POST') { needRoot(w); return send(res, 200, { name: await makeBackup('manual') }); }
  if (p === 'backup/download') {
    needRoot(w);
    const n = path.basename(url.searchParams.get('name') || '');
    return serveFile(req, res, path.join(BACKUP_DIR, n), n, { download: true });
  }
  if (p === 'backup/delete' && m === 'POST') {
    needRoot(w);
    const b = await readJson(req, 10_000);
    try { fs.unlinkSync(path.join(BACKUP_DIR, path.basename(String(b.name)))); } catch {}
    return send(res, 200, { ok: true });
  }
  if (p === 'export') {
    needRoot(w);
    const d = await dumpAll();
    return send(res, 200, JSON.stringify(d, (k, v) => typeof v === 'bigint' ? Number(v) : v), { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="shn-export.json"' });
  }
  throw new HttpError(404, 'not found');
}
