/* کلاینت ساده‌ی S3 (آروان) با امضای SigV4 در مرورگر */
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function sha256(s) { return hex(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s)); }
async function hmacRaw(key, msg) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
export const cfg = () => window.SHN_CFG;
const uriEnc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const keyPath = (key) => key.split('/').map(uriEnc).join('/');

async function signed(method, key, query, extraHeaders) {
  const c = cfg();
  const host = new URL(c.endpoint).host;
  const path = '/' + c.bucket + (key ? '/' + keyPath(key) : '');
  const now = new Date();
  const amz = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amz.slice(0, 8);
  const qs = Object.keys(query || {}).sort().map((k) => uriEnc(k) + '=' + uriEnc(query[k])).join('&');
  const headers = { host, 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD', 'x-amz-date': amz, ...(extraHeaders || {}) };
  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const canonHeaders = names.map((n) => n + ':' + String(headers[Object.keys(headers).find((k) => k.toLowerCase() === n)]).trim() + '\n').join('');
  const signedHeaders = names.join(';');
  const canon = [method, path, qs, canonHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const scope = `${day}/${c.region}/s3/aws4_request`;
  const sts = ['AWS4-HMAC-SHA256', amz, scope, await sha256(canon)].join('\n');
  let k = await hmacRaw(enc.encode('AWS4' + c.secretKey), day);
  k = await hmacRaw(k, c.region); k = await hmacRaw(k, 's3'); k = await hmacRaw(k, 'aws4_request');
  const sig = hex(await hmacRaw(k, sts));
  const auth = `AWS4-HMAC-SHA256 Credential=${c.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
  const url = c.endpoint.replace(/\/$/, '') + path + (qs ? '?' + qs : '');
  const out = {};
  for (const n of Object.keys(headers)) if (n.toLowerCase() !== 'host') out[n] = headers[n];
  out.Authorization = auth;
  return { url, headers: out };
}

export async function put(key, body, o = {}) {
  const ct = o.contentType || 'application/octet-stream';
  const acl = o.acl || (/^files\//.test(key) ? 'public-read' : null);
  const s = await signed('PUT', key, null, acl ? { 'content-type': ct, 'x-amz-acl': acl } : { 'content-type': ct });
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', s.url);
    for (const h in s.headers) x.setRequestHeader(h, s.headers[h]);
    if (o.onProgress && x.upload) x.upload.onprogress = (e) => { if (e.lengthComputable) o.onProgress(e.loaded / e.total); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error('S3 PUT ' + x.status + ' ' + (x.responseText || '').slice(0, 200))));
    x.onerror = () => reject(new Error('S3 network error (CORS یا اتصال)'));
    x.send(body);
  });
}
export async function setPublic(key) {
  const s = await signed('PUT', key, { acl: '' }, { 'x-amz-acl': 'public-read' });
  const r = await fetch(s.url, { method: 'PUT', headers: s.headers });
  if (!r.ok) throw new Error('S3 ACL ' + r.status);
}
export async function get(key, as = 'text') {
  const s = await signed('GET', key, null, {});
  const r = await fetch(s.url, { headers: s.headers });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('S3 GET ' + r.status);
  return as === 'blob' ? r.blob() : as === 'buffer' ? r.arrayBuffer() : r.text();
}
export async function del(key) {
  const s = await signed('DELETE', key, null, {});
  const r = await fetch(s.url, { method: 'DELETE', headers: s.headers });
  if (!r.ok && r.status !== 404) throw new Error('S3 DELETE ' + r.status);
}
export async function list(prefix, startAfter) {
  const out = []; let token = null;
  for (let i = 0; i < 50; i++) {
    const q = { 'list-type': '2', prefix, 'max-keys': '1000' };
    if (startAfter) q['start-after'] = startAfter;
    if (token) q['continuation-token'] = token;
    const s = await signed('GET', '', q, {});
    const r = await fetch(s.url, { headers: s.headers });
    if (!r.ok) throw new Error('S3 LIST ' + r.status);
    const doc = new DOMParser().parseFromString(await r.text(), 'application/xml');
    for (const c of doc.getElementsByTagName('Contents')) {
      out.push({ key: c.getElementsByTagName('Key')[0].textContent, size: +(c.getElementsByTagName('Size')[0] || {}).textContent || 0, modified: (c.getElementsByTagName('LastModified')[0] || {}).textContent });
    }
    const t = doc.getElementsByTagName('NextContinuationToken')[0];
    if (t && doc.getElementsByTagName('IsTruncated')[0].textContent === 'true') token = t.textContent; else break;
  }
  return out;
}
export const publicUrl = (key) => (cfg().publicBase || cfg().endpoint.replace(/\/$/, '') + '/' + cfg().bucket).replace(/\/$/, '') + '/' + keyPath(key);

/* بعد از آپلود: بررسی می‌کند فایل برای عموم باز می‌شود؛ اگر نه، ACL را جداگانه می‌گذارد و در صورت شکست پیام روشن می‌دهد */
export async function ensurePublic(key) {
  const probe = async () => { try { const r = await fetch(publicUrl(key), { method: 'HEAD', cache: 'no-store' }); return r.status; } catch { return 0; } };
  let st = await probe(); if (st >= 200 && st < 300) return true;
  let why = '';
  try { await setPublic(key); } catch (e) { why = e.message; }
  st = await probe(); if (st >= 200 && st < 300) return true;
  const msg = 'فایل آپلود شد ولی برای عموم باز نمی‌شود (' + (st || 'بدون پاسخ') + (why ? ' / ' + why : '') + '). در پنل آروان سطل را «عمومی» کنید یا اجازه‌ی ACL بدهید.';
  console.warn('[acl]', msg);
  try { window.SHN && window.SHN.toast && window.SHN.toast(msg, 'error'); } catch {}
  return false;
}
