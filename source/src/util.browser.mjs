/* نسخه‌ی مرورگر util: بدون node:crypto و Buffer. (امنیت نشست‌ها در حالت استاتیک نمایشی است) */
export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

export function signJwt(payload, ttlSec = 3600) {
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSec };
  return { token: 'shn.' + b64u(enc.encode(JSON.stringify(body))) + '.local', exp: body.exp };
}
export function verifyJwt(tok) {
  try {
    const p = String(tok).split('.');
    if (p[0] !== 'shn' || !p[1]) return null;
    const body = JSON.parse(dec.decode(unb64u(p[1])));
    if (!body.exp || body.exp < Date.now() / 1000) return null;
    return body;
  } catch { return null; }
}
export const hmac = () => '';
export function randomToken() { const u = new Uint8Array(32); crypto.getRandomValues(u); return b64u(u); }
export function claimsOf(req, url) {
  const a = req.headers.authorization || '';
  const t = a.startsWith('Bearer ') ? a.slice(7) : (url && url.searchParams.get('t')) || '';
  const c = t ? verifyJwt(t) : null;
  return c && c.sub ? c : null;
}
export const ip = () => 'local';
export async function readBody(req) {
  const chunks = []; let n = 0;
  for await (const c of req) { chunks.push(c); n += c.length; }
  const out = new Uint8Array(n); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  out.toString = () => dec.decode(out);
  return out;
}
export async function readJson(req) {
  const b = await readBody(req);
  if (!b.length) return {};
  try { return JSON.parse(dec.decode(b)); } catch { throw new HttpError(400, 'JSON نامعتبر'); }
}
export function send(res, status, data, headers = {}) {
  const isStr = typeof data === 'string';
  const body = isStr ? data : JSON.stringify(data, (k, v) => typeof v === 'bigint' ? Number(v) : v);
  res.writeHead(status, { 'Content-Type': isStr ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', ...headers });
  res.end(body);
}
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const a = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (a.length >= max) { hits.set(key, a); return false; }
  a.push(now); hits.set(key, a); return true;
}
export const secret = () => 'local';
