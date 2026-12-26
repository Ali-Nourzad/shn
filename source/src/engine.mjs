import { PGlite } from '/vendor/pglite/index.js';
import { pgcrypto } from '/vendor/pglite/contrib/pgcrypto.js';
import { db, setDb, invalidateCatalog, qi } from './db.browser.mjs';
import { HttpError, claimsOf, verifyJwt } from './util.browser.mjs';
import * as s3 from './s3.mjs';
import { handleAuth } from './auth.mjs';
import { handleRest } from './postgrest.mjs';
import { handleStorage, uploadObject, objKey, mimeOf } from './storage.browser.mjs';
import { handleStudio } from './studio.browser.mjs';
import { handleSetup, needsSetup } from './setup.browser.mjs';
import CLIPS_SQL from './clips.sql';

const CID = (() => { try { let c = localStorage.getItem('shn-cid'); if (!c) { c = Math.random().toString(36).slice(2, 8); localStorage.setItem('shn-cid', c); } return c; } catch { return 'x' + Math.random().toString(36).slice(2, 6); } })();
const pad = (n) => String(n).padStart(14, '0');
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const cfg = () => window.SHN_CFG;

/* ---------- نمایش وضعیت راه‌اندازی ---------- */
let overlay = null;
function say(msg, err) {
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.setAttribute('style', 'position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:rgba(15,18,27,.92);color:#fff;font:16px/2 Tahoma,sans-serif;text-align:center;padding:24px;direction:rtl');
    (document.body || document.documentElement).appendChild(overlay);
  }
  overlay.textContent = msg; overlay.style.color = err ? '#ffb4b4' : '#fff';
}
function hideSay() { if (overlay) { overlay.remove(); overlay = null; } }

/* ---------- قفل تک‌تب (PGlite روی IndexedDB فقط یک نمونه می‌تواند باشد) ---------- */
async function takeLock() {
  if (!navigator.locks) return;
  for (let i = 0; i < 60; i++) {
    const got = await new Promise((resolve) => {
      navigator.locks.request('shn-db', { ifAvailable: true }, (l) => { if (!l) { resolve(false); return; } resolve(true); return new Promise(() => {}); });
    });
    if (got) return;
    if (i === 6) say('سایت در تب دیگری باز است؛ آن را ببندید یا چند ثانیه صبر کنید…');
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('سایت در تب دیگری باز است. آن تب را ببندید و صفحه را تازه کنید.');
}

/* ---------- راه‌اندازی دیتابیس ---------- */
const DBNAME = 'shn';
let lastTs = 0;
let applied = new Set();
let ownTs = 0;

async function fetchBlob(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error('دریافت ' + url + ' ناموفق: ' + r.status); return r.blob(); }
function deleteIdb() {
  return new Promise((res) => { const q = indexedDB.deleteDatabase('/pglite/' + DBNAME); q.onsuccess = q.onerror = q.onblocked = () => res(); });
}

async function getRemoteMeta() {
  /* اگر ارتباط با سطل خراب باشد، خطا می‌دهیم تا بی‌صدا با دیتابیس خالی شروع نکنیم */
  try { const t = await s3.get('snapshot/meta.json'); return t ? JSON.parse(t) : null; }
  catch (e) { throw new Error('ارتباط با سطل آروان برقرار نشد (کلیدها، نام سطل یا CORS را بررسی کنید): ' + e.message); }
}
async function openDatabase(meta) {
  const seedVer = cfg().seedVersion || '1';
  const fresh = ls.get('shn-init') !== seedVer;
  let dataBlob = null;
  if (fresh) {
    say('در حال آماده‌سازی پایگاه داده (بار اول چند ثانیه طول می‌کشد)…');
    if (meta) dataBlob = await s3.get('snapshot/db.tgz', 'blob');
    if (!dataBlob) dataBlob = await fetchBlob('/app/seed.tgz');
    await deleteIdb();
  }
  const d = new PGlite('idb://' + DBNAME, { extensions: { pgcrypto }, ...(fresh ? { loadDataDir: dataBlob } : {}) });
  await d.waitReady;
  setDb(d);
  if (fresh) {
    applied = new Set(meta && meta.applied || []);
    lastTs = meta && meta.ts || 0;
    ls.set('shn-applied', JSON.stringify([...applied])); ls.set('shn-last', String(lastTs));
    ls.set('shn-init', seedVer);
  } else {
    try { applied = new Set(JSON.parse(ls.get('shn-applied') || '[]')); } catch { applied = new Set(); }
    lastTs = +ls.get('shn-last') || 0;
  }
  return { d, fresh };
}
async function userCount() { return Number((await db.query('select count(*)::int c from auth.users')).rows[0].c); }

/* ---------- ارسال تغییرات محلی به S3 ---------- */
async function writeLog(entries, tag) {
  ownTs = Math.max(Date.now(), ownTs + 1);
  const key = `log/${pad(ownTs)}-${CID}-${tag}.json`;
  await s3.put(key, JSON.stringify(entries), { contentType: 'application/json' });
  markApplied(key);
}
let flushing = Promise.resolve();
export function flush() {
  flushing = flushing.then(async () => {
    const r = await db.query('select seq, tbl, op, data from public.__changes order by seq');
    if (!r.rows.length) return;
    const last = r.rows[r.rows.length - 1].seq;
    await writeLog(r.rows.map((x) => [x.tbl, x.op, x.data]), last);
    await db.query('delete from public.__changes where seq <= $1', [last]);
  }).catch((e) => { console.warn('[sync] flush', e.message); });
  return flushing;
}
function markApplied(key) {
  applied.add(key);
  const ts = +key.slice(4, 18);
  if (ts > lastTs) lastTs = ts;
  const arr = [...applied].sort().slice(-400); applied = new Set(arr);
  ls.set('shn-applied', JSON.stringify(arr)); ls.set('shn-last', String(lastTs));
}

/* ---------- دریافت تغییرات دیگران ---------- */
const pkCache = {};
async function pkOf(tx, schema, table) {
  const k = schema + '.' + table;
  if (!pkCache[k]) {
    const r = await tx.query(`select a.attname a from pg_index i join pg_class c on c.oid = i.indrelid join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum = any(i.indkey) where i.indisprimary and n.nspname = $1 and c.relname = $2`, [schema, table]);
    const c = await tx.query('select column_name c from information_schema.columns where table_schema = $1 and table_name = $2', [schema, table]);
    pkCache[k] = { pk: r.rows.map((x) => x.a), cols: c.rows.map((x) => x.c) };
  }
  return pkCache[k];
}
async function runReplica(sql) {
  await db.transaction(async (tx) => { await tx.exec('set local session_replication_role = replica'); await tx.exec(sql); });
  for (const k in pkCache) delete pkCache[k];
  await ensureCapture(); invalidateCatalog();
}
async function applyChanges(changes) {
  let buf = [];
  for (const c of changes) {
    if (c[0] === '__sql') { if (buf.length) await applyData(buf); buf = []; await runReplica(c[2].sql); }
    else buf.push(c);
  }
  if (buf.length) await applyData(buf);
}
async function applyData(changes) {
  await db.transaction(async (tx) => {
    await tx.exec('set local session_replication_role = replica');
    for (const [full, op, data] of changes) {
      const [schema, table] = full.split('.');
      const { pk, cols } = await pkOf(tx, schema, table);
      if (!cols.length) continue;
      const T = qi(schema) + '.' + qi(table);
      const js = JSON.stringify(data);
      if (op === 'D') {
        if (!pk.length) continue;
        await tx.query(`delete from ${T} t using (select * from json_populate_record(null::${T}, $1::json)) r where ${pk.map((c) => `t.${qi(c)} = r.${qi(c)}`).join(' and ')}`, [js]);
      } else {
        const cl = cols.map(qi).join(', ');
        const upd = cols.filter((c) => !pk.includes(c));
        await tx.query(`insert into ${T} (${cl}) select ${cl} from json_populate_record(null::${T}, $1::json)` +
          (pk.length ? ` on conflict (${pk.map(qi).join(', ')}) ${upd.length ? 'do update set ' + upd.map((c) => `${qi(c)} = excluded.${qi(c)}`).join(', ') : 'do nothing'}` : ''), [js]);
      }
    }
  });
}
let polling = false;
export async function poll() {
  if (polling) return; polling = true;
  try {
    const after = 'log/' + pad(Math.max(0, lastTs - 120000));
    const items = (await s3.list('log/', after)).map((x) => x.key).filter((k) => !applied.has(k) && /^log\/\d{14}-/.test(k)).sort();
    let n = 0;
    for (const k of items) {
      const cid = k.split('-')[1];
      if (cid === CID) { markApplied(k); continue; }
      const t = await s3.get(k);
      if (t) { try { await applyChanges(JSON.parse(t)); n++; } catch (e) { console.warn('[sync] apply', k, e.message); } }
      markApplied(k);
    }
    if (n) invalidateCatalog();
  } catch (e) { console.warn('[sync] poll', e.message); }
  polling = false;
}

/* ---------- ثبت تغییر برای جدول‌های تازه + اجرای SQL مدیر ---------- */
const ATTACH_SQL = `create or replace function public.__attach() returns void language plpgsql as $f$
declare r record;
begin
  for r in select table_schema s, table_name t from information_schema.tables
    where table_type = 'BASE TABLE' and ((table_schema = 'public' and table_name not like '\\_\\_%') or (table_schema = 'auth' and table_name in ('users','identities')) or (table_schema = 'storage' and table_name in ('buckets','objects')))
      and not exists (select 1 from pg_trigger g where g.tgrelid = (quote_ident(table_schema) || '.' || quote_ident(table_name))::regclass and g.tgname = '__cap')
  loop
    execute format('create trigger __cap after insert or update or delete on %I.%I for each row execute function public.__cap()', r.s, r.t);
  end loop;
end $f$; select public.__attach();`;
async function ensureCapture() { await db.exec(ATTACH_SQL); }
export async function runSql(q) {
  const stripped = q.replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*/g, '');
  const ddl = /\b(create|alter|drop|truncate|grant|revoke|reindex|comment\s+on)\b/i.test(stripped);
  if (!ddl) { const rs = await db.exec(q); flush(); return rs; }
  await flush();
  const rs = await db.transaction(async (tx) => { await tx.exec('set local session_replication_role = replica'); return tx.exec(q); });
  for (const k in pkCache) delete pkCache[k];
  await ensureCapture(); invalidateCatalog();
  try { await writeLog([['__sql', 'X', { sql: q }]], 'ddl'); } catch (e) { console.warn('[sync] ddl log', e.message); }
  return rs;
}

/* ---------- نسخه‌ی کامل (snapshot) و پشتیبان ---------- */
export async function publishSnapshot(asBackup) {
  await flush();
  const blob = await db.dumpDataDir('gzip');
  const ts = Math.max(lastTs, 0);
  const meta = { ts, at: new Date().toISOString(), applied: [...applied].sort().slice(-400) };
  await s3.put('snapshot/db.tgz', blob, { contentType: 'application/gzip' });
  await s3.put('snapshot/meta.json', JSON.stringify(meta), { contentType: 'application/json' });
  let name = 'snapshot';
  if (asBackup) {
    name = 'shn-' + new Date().toISOString().replace(/[:.]/g, '-') + '.tar.gz';
    await s3.put('backups/' + name, blob, { contentType: 'application/gzip' });
    const all = (await s3.list('backups/')).sort((a, b) => a.key.localeCompare(b.key));
    while (all.length > 7) await s3.del(all.shift().key);
  }
  return name;
}
export async function listBackups() {
  try { return (await s3.list('backups/')).map((x) => ({ name: x.key.slice(8), size: x.size, created_at: x.modified })); } catch { return []; }
}
export async function deleteBackup(name) { await s3.del('backups/' + name.replace(/[^\w.-]/g, '')); }

/* ---------- مسیریابی درخواست‌ها (به‌جای سرور) ---------- */
function fakeReq(method, headers, body) {
  const h = {}; headers.forEach((v, k) => { h[k.toLowerCase()] = v; });
  return { method, headers: h, socket: {}, [Symbol.asyncIterator]: async function* () { if (body && body.length) yield body; } };
}
function fakeRes() {
  const r = { status: 200, headers: {}, chunks: [], headersSent: false, setHeader(k, v) { r.headers[k] = v; }, writeHead(s, h) { r.status = s; Object.assign(r.headers, h || {}); r.headersSent = true; },
    end(b) { if (b !== undefined && b !== null && b !== '') r.chunks.push(b); r.done = true; } };
  return r;
}
const MUTATING = /^(POST|PATCH|PUT|DELETE)$/;

export async function handle(request) {
  const url = new URL(request.url);
  const p = url.pathname;
  const body = new Uint8Array(await request.arrayBuffer());
  const req = fakeReq(request.method, request.headers, body);
  const res = fakeRes();
  try {
    if (p.startsWith('/auth/v1')) await handleAuth(req, res, url);
    else if (p.startsWith('/rest/v1')) await handleRest(req, res, url, db);
    else if (p.startsWith('/storage/v1')) await handleStorage(req, res, url);
    else if (p.startsWith('/studio/api')) await handleStudio(req, res, url);
    else if (p.startsWith('/setup/api')) await handleSetup(req, res, url, { afterSetup, rewriteMedia });
    else throw new HttpError(404, 'not found');
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('[local]', p, e);
    const o = e instanceof HttpError ? { message: e.message, error: e.message, ...e.extra } : { message: e.message || 'خطای داخلی', error: e.message || 'خطای داخلی' };
    res.status = status; res.headers = { 'Content-Type': 'application/json; charset=utf-8' }; res.chunks = [JSON.stringify(o)];
  }
  if (MUTATING.test(request.method) && !p.startsWith('/studio/api/backup') && res.status < 400) { flush(); if (/^\/(rest|storage)\/v1/.test(p) && /^(PATCH|DELETE|PUT)$/.test(request.method)) scheduleGc(); }
  const nb = res.status === 204 || res.status === 304;
  return new Response(nb ? null : res.chunks.length ? res.chunks.join('') : '', { status: res.status, headers: res.headers });
}

const rewriteMedia = (v) => v.replace(/https?:\/\/[^\s"'<>)]*?(?:\/sb)?\/storage\/v1\/object\/public\//g, s3.publicUrl('files/'));
async function afterSetup() { await db.query('delete from public.__changes'); await publishSnapshot(false); }

/* آپلود از رابط (سایت و استودیو) */
export async function upload(token, bucket, path, file, onProgress) {
  const claims = verifyJwt(token);
  return uploadObject(claims && claims.sub ? claims : null, bucket, path, file, onProgress);
}
export async function studioUpload(token, bucket, path, file, onProgress) {
  const claims = verifyJwt(token);
  const r = claims && claims.sub ? await db.query("select 1 from public.profiles where id = $1 and is_root and status = 'active'", [claims.sub]) : { rows: [] };
  if (!r.rows.length) throw new HttpError(403, 'فقط مدیر اصلی');
  await db.query('insert into storage.buckets (id, name, public) values ($1, $1, true) on conflict do nothing', [bucket]);
  await s3.put(objKey(bucket, path), file, { contentType: mimeOf(path), onProgress });
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3::jsonb) on conflict (bucket_id, name) do update set metadata = excluded.metadata, updated_at = now()`,
    [bucket, path, JSON.stringify({ size: file.size, mimetype: mimeOf(path) })]);
  s3.ensurePublic(objKey(bucket, path));
  flush();
  return { ok: true, path };
}

/* ---------- پاکسازی خودکار فایل‌های بی‌مصرف + عمومی‌کردن فایل‌ها ---------- */
let gcT = null, gcRunning = false;
export function scheduleGc() { clearTimeout(gcT); gcT = setTimeout(() => { gc().catch((e) => console.warn('[gc]', e.message)); }, 15000); }
const safeDec = (t) => { try { return decodeURIComponent(t); } catch { return t; } };
export async function gc() {
  if (gcRunning) return; gcRunning = true;
  try {
    await flushing; try { await poll(); } catch {}
    if ((await userCount()) === 0) return;
    const tabs = (await db.query("select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name not like '\\_\\_%'")).rows;
    let hay = '';
    for (const { t } of tabs) { const r = await db.query(`select coalesce(string_agg(to_jsonb(x)::text, ' '), '') s from public."${t}" x`); hay += ' ' + r.rows[0].s; }
    try { hay += ' ' + (await db.query("select coalesce(string_agg(raw_user_meta_data::text, ' '), '') s from auth.users")).rows[0].s; } catch {}
    hay += ' ' + safeDec(hay);
    const objs = await s3.list('files/'), cutoff = Date.now() - (cfg().gcGrace ?? 3600e3); let n = 0;
    for (const o of objs) {
      if (n >= 300) break;
      const rel = o.key.slice(6), i = rel.indexOf('/'); if (i < 0) continue;
      const bucket = rel.slice(0, i), name = rel.slice(i + 1);
      if (o.modified && Date.parse(o.modified) > cutoff) continue;      /* آپلودِ تازه ممکن است هنوز ذخیره نشده باشد */
      if (hay.includes(name) || hay.includes(encodeURI(name)) || hay.includes(rel)) continue;
      await s3.del(o.key); n++;
      await db.query('delete from storage.objects where bucket_id = $1 and name = $2', [bucket, name]);
    }
    if (n) { console.info('[gc] deleted', n, 'unused files'); flush(); }
  } finally { gcRunning = false; }
}
/* فایل‌هایی که قبلاً خصوصی آپلود شده‌اند یک بار عمومی می‌شوند */
async function repairAcl() {
  if (ls.get('shn-acl1') === '1') return;
  try {
    const objs = await s3.list('files/'); let bad = 0;
    for (const o of objs) { try { await s3.setPublic(o.key); } catch { bad++; } }
    if (!bad) ls.set('shn-acl1', '1'); else console.warn('[acl] failed for', bad, 'files');
  } catch (e) { console.warn('[acl]', e.message); }
}

/* ---------- شروع ---------- */
let started = null;
export function start() {
  if (started) return started;
  started = (async () => {
    try {
      if (!cfg() || !cfg().accessKey || /PUT_YOUR/.test(cfg().accessKey)) throw new Error('فایل app/config.js پر نشده است (کلید و نام سطل آروان).');
      await takeLock();
      const meta = await getRemoteMeta();
      const { fresh } = await openDatabase(meta);
      invalidateCatalog();
      try { await db.exec(CLIPS_SQL); } catch (e) { console.warn('clips-migrate', e.message); }
      try { await ensureCapture(); } catch (e) { console.warn('capture', e.message); }
      try { await db.exec("alter table public.pages drop constraint if exists pages_kind_check; alter table public.pages add constraint pages_kind_check check (kind in ('page','card','writing','link','dropdown','audio','image','video','riddle','note','question','survey'))"); } catch (e) { console.warn('kind-migrate', e.message); }
      if (!fresh) {
        const n = await userCount();
        /* دستگاهی که قبل از ورود داده باز شده و خالی مانده: از نسخه‌ی کامل سطل دوباره بارگیری می‌شود */
        if (meta && n === 0) {
          let tried = false; try { tried = sessionStorage.getItem('shn-retry') === '1'; sessionStorage.setItem('shn-retry', '1'); } catch {}
          if (!tried) { ls.set('shn-init', ''); say('در حال دریافت داده‌ها از سطل…'); try { await db.close(); } catch {} location.reload(); await new Promise(() => {}); }
        }
        /* دستگاهی که داده دارد ولی نسخه‌ی کامل روی سطل نیست (مثلاً آپلود قبلی ناموفق بود) */
        if (!meta && n > 0) publishSnapshot(false).catch((e) => console.warn('[sync] snapshot', e.message));
      }
      hideSay();
      poll();
      setInterval(() => { if (!document.hidden) poll(); }, 3000);
      setInterval(() => { flush(); }, 8000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
      addEventListener('pagehide', () => { flush(); });
      window.SHN_API = { flush, poll, publishSnapshot, gc };
      setTimeout(() => { repairAcl(); }, 6000);
      return { handle, upload, studioUpload };
    } catch (e) { console.error(e); say('خطا در راه‌اندازی: ' + e.message, true); throw e; }
  })();
  return started;
}
