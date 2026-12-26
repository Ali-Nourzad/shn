import { asRole, db } from './db.browser.mjs';
import { HttpError, readJson, send, claimsOf } from './util.browser.mjs';
import * as s3 from './s3.mjs';

const MIME = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', json: 'application/json' };
export const mimeOf = (n) => MIME[String(n).split('.').pop().toLowerCase()] || 'application/octet-stream';
export const objKey = (bucket, name) => 'files/' + bucket + '/' + name;

/* آپلود: ردیف (با RLS) + فایل در S3 */
export async function uploadObject(claims, bucket, name, file, onProgress) {
  if (!claims) throw new HttpError(401, 'Unauthorized');
  if (!bucket || !name || name.split('/').some((s) => s === '..' || s === '')) throw new HttpError(400, 'مسیر نامعتبر');
  try {
    await asRole(claims, async (tx) => {
      await tx.query('insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, auth.uid(), $3::jsonb)',
        [bucket, name, JSON.stringify({ size: file.size, mimetype: mimeOf(name) })]);
    });
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'The resource already exists', { statusCode: '409' });
    if (e.code === '42501') throw new HttpError(403, 'new row violates row-level security policy', { statusCode: '403' });
    throw new HttpError(400, e.message);
  }
  try { await s3.put(objKey(bucket, name), file, { contentType: mimeOf(name), onProgress }); }
  catch (e) { try { await asRole(claims, (tx) => tx.query('delete from storage.objects where bucket_id = $1 and name = $2', [bucket, name])); } catch {} throw new HttpError(502, e.message); }
  s3.ensurePublic(objKey(bucket, name));
  return { Key: bucket + '/' + name, path: name };
}

export async function handleStorage(req, res, url) {
  const m = req.method;
  const seg = url.pathname.replace(/^\/storage\/v1\//, '').split('/').map(decodeURIComponent);
  if (m === 'POST' && seg[0] === 'object' && seg[1] === 'sign') {
    const bucket = seg[2], name = seg.slice(3).join('/');
    const claims = claimsOf(req);
    const ok = await asRole(claims, async (tx) => (await tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, name])).rows.length);
    if (!ok) throw new HttpError(404, 'Object not found');
    return send(res, 200, { signedURL: s3.publicUrl(objKey(bucket, name)) });
  }
  if (m === 'DELETE' && seg[0] === 'object') {
    const bucket = seg[1];
    const body = await readJson(req);
    const names = Array.isArray(body.prefixes) ? body.prefixes : [];
    let del;
    try { del = await asRole(claimsOf(req), async (tx) => (await tx.query('delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name', [bucket, names])).rows); }
    catch (e) { throw new HttpError(403, e.message); }
    for (const r of del) { try { await s3.del(objKey(bucket, r.name)); } catch {} }
    return send(res, 200, del.map((r) => ({ name: r.name, bucket_id: bucket })));
  }
  throw new HttpError(404, 'not found');
}
