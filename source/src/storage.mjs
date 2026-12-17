import fs from 'node:fs';
import path from 'node:path';
import { db, asRole, STORAGE_DIR } from './db.mjs';
import { HttpError, readBody, readJson, send, claimsOf, hmac } from './util.mjs';
import { pgErr } from './postgrest.mjs';

const MIME = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8', json: 'application/json', zip: 'application/zip' };
export const mimeOf = (n) => MIME[String(n).split('.').pop().toLowerCase()] || 'application/octet-stream';
const SAFE_INLINE = /^(image\/(jpeg|png|gif|webp)|video\/|audio\/|application\/pdf)/;

export function filePath(bucket, name) {
  const b = String(bucket), n = String(name);
  if (!/^[\w.-]+$/.test(b) || n.split('/').some((s) => s === '..' || s === '') || n.includes('\0')) throw new HttpError(400, 'مسیر نامعتبر');
  return path.join(STORAGE_DIR, b, ...n.split('/'));
}

/* ارسال فایل با پشتیبانی Range (برای پخش ویدیو) */
export function serveFile(req, res, fp, name, extra = {}) {
  let st;
  try { st = fs.statSync(fp); if (!st.isFile()) throw 0; } catch { throw new HttpError(404, 'Object not found'); }
  const mime = mimeOf(name);
  const h = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': extra.cache || 'private, max-age=300', 'X-Content-Type-Options': 'nosniff', ...extra.headers };
  if (!SAFE_INLINE.test(mime)) { h['Content-Disposition'] = 'attachment'; h['Content-Security-Policy'] = "default-src 'none'; sandbox"; }
  if (extra.download) h['Content-Disposition'] = 'attachment; filename*=UTF-8\'\'' + encodeURIComponent(path.basename(name));
  const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (rg && (rg[1] || rg[2])) {
    let s = rg[1] ? +rg[1] : st.size - +rg[2], e = rg[1] && rg[2] ? Math.min(+rg[2], st.size - 1) : st.size - 1;
    if (s > e || s >= st.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
    res.writeHead(206, { ...h, 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Content-Length': e - s + 1 });
    return fs.createReadStream(fp, { start: s, end: e }).pipe(res);
  }
  res.writeHead(200, { ...h, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(fp).pipe(res);
}

/* ذخیره‌ی فایل روی دیسک */
export function writeFileSafe(bucket, name, buf) {
  const fp = filePath(bucket, name);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, buf);
  return fp;
}

export async function handleStorage(req, res, url) {
  const m = req.method;
  if (m === 'OPTIONS') return send(res, 204, '');
  const rest = url.pathname.replace(/^\/storage\/v1\//, '');
  const seg = rest.split('/').map(decodeURIComponent);

  // GET /object/public/<bucket>/<path>
  if ((m === 'GET' || m === 'HEAD') && seg[0] === 'object' && seg[1] === 'public') {
    const bucket = seg[2], name = seg.slice(3).join('/');
    const b = await db.query('select public from storage.buckets where id = $1', [bucket]);
    if (!b.rows.length || !b.rows[0].public) throw new HttpError(404, 'Object not found');
    const o = await db.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, name]);
    if (!o.rows.length) throw new HttpError(404, 'Object not found');
    return serveFile(req, res, filePath(bucket, name), name, { cache: 'public, max-age=86400' });
  }
  // GET /object/sign/<bucket>/<path>?token=
  if ((m === 'GET' || m === 'HEAD') && seg[0] === 'object' && seg[1] === 'sign') {
    const bucket = seg[2], name = seg.slice(3).join('/');
    const tok = url.searchParams.get('token') || '';
    const [exp, sig] = tok.split('.');
    if (!exp || !sig || +exp < Date.now() / 1000 || sig !== hmac(`${bucket}/${name}:${exp}`)) throw new HttpError(403, 'Invalid or expired token');
    return serveFile(req, res, filePath(bucket, name), name);
  }
  // POST /object/sign/<bucket>/<path>  => لینک امضاشده (RLS: باید بتواند فایل را ببیند)
  if (m === 'POST' && seg[0] === 'object' && seg[1] === 'sign') {
    const bucket = seg[2], name = seg.slice(3).join('/');
    const body = await readJson(req, 10_000);
    const claims = claimsOf(req);
    let ok;
    try { ok = await asRole(claims, async (tx) => (await tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, name])).rows.length); }
    catch (e) { throw pgErr(e); }
    if (!ok) throw new HttpError(404, 'Object not found');
    const exp = Math.floor(Date.now() / 1000) + Math.min(Math.max(+body.expiresIn || 3600, 60), 86400 * 7);
    const sig = hmac(`${bucket}/${name}:${exp}`);
    const enc = name.split('/').map(encodeURIComponent).join('/');
    return send(res, 200, { signedURL: `/object/sign/${encodeURIComponent(bucket)}/${enc}?token=${exp}.${sig}` });
  }
  // GET /object/authenticated/<bucket>/<path>
  if (m === 'GET' && seg[0] === 'object' && seg[1] === 'authenticated') {
    const bucket = seg[2], name = seg.slice(3).join('/');
    const claims = claimsOf(req);
    const ok = await asRole(claims, async (tx) => (await tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, name])).rows.length);
    if (!ok) throw new HttpError(404, 'Object not found');
    return serveFile(req, res, filePath(bucket, name), name);
  }
  // POST /object/<bucket>/<path>  (آپلود)
  if (m === 'POST' && seg[0] === 'object') {
    const bucket = seg[1], name = seg.slice(2).join('/');
    if (!bucket || !name) throw new HttpError(400, 'مسیر نامعتبر');
    const claims = claimsOf(req);
    if (!claims) throw new HttpError(401, 'Unauthorized');
    const maxMb = +process.env.MAX_UPLOAD_MB || 600;
    const raw = await readBody(req, maxMb * 1024 * 1024);
    const ct = req.headers['content-type'] || '';
    let buf;
    if (/multipart\/form-data/i.test(ct)) {
      const fd = await new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: raw }).formData();
      let f = null;
      for (const [, v] of fd) if (typeof v === 'object' && v && 'arrayBuffer' in v) { f = v; break; }
      if (!f) throw new HttpError(400, 'فایلی ارسال نشد');
      buf = Buffer.from(await f.arrayBuffer());
    } else buf = raw;
    const mime = mimeOf(name);
    try {
      await asRole(claims, async (tx) => {
        await tx.query(`insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, auth.uid(), $3::jsonb)`,
          [bucket, name, JSON.stringify({ size: buf.length, mimetype: mime })]);
      });
    } catch (e) {
      if (e.code === '23505') throw new HttpError(409, 'The resource already exists', { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      if (e.code === '42501') throw new HttpError(403, 'new row violates row-level security policy', { statusCode: '403', message: 'new row violates row-level security policy' });
      throw pgErr(e);
    }
    writeFileSafe(bucket, name, buf);
    return send(res, 200, { Key: bucket + '/' + name, path: name });
  }
  // DELETE /object/<bucket>  body {prefixes:[...]}
  if (m === 'DELETE' && seg[0] === 'object') {
    const bucket = seg[1];
    const body = await readJson(req, 100_000);
    const names = Array.isArray(body.prefixes) ? body.prefixes : [];
    const claims = claimsOf(req);
    let del;
    try { del = await asRole(claims, async (tx) => (await tx.query('delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name', [bucket, names])).rows); }
    catch (e) { throw pgErr(e); }
    for (const r of del) { try { fs.unlinkSync(filePath(bucket, r.name)); } catch {} }
    return send(res, 200, del.map((r) => ({ name: r.name, bucket_id: bucket })));
  }
  throw new HttpError(404, 'not found');
}

/* فایل‌های بی‌صاحب (ردیفشان توسط توابع حذف شده) پاک شوند */
export async function cleanupOrphans() {
  try {
    const rows = (await db.query('select bucket_id, name from storage.objects')).rows;
    const keep = new Set(rows.map((r) => r.bucket_id + '/' + r.name));
    const walk = (dir, rel) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) { walk(p, r); try { fs.rmdirSync(p); } catch {} }
        else if (!keep.has(r)) { fs.unlinkSync(p); }
      }
    };
    if (fs.existsSync(STORAGE_DIR)) walk(STORAGE_DIR, '');
  } catch (e) { console.error('[cleanup]', e.message); }
}
