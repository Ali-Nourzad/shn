import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './db.mjs';

export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

/* ---------- کلید مخفی (JWT/امضا) ---------- */
function loadSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) return process.env.JWT_SECRET;
  const f = path.join(DATA_DIR, 'secret.key');
  try { return fs.readFileSync(f, 'utf8').trim(); } catch {}
  const s = crypto.randomBytes(48).toString('hex');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}
let SECRET = null;
export const secret = () => (SECRET ||= loadSecret());

const b64u = (b) => Buffer.from(b).toString('base64url');
export function signJwt(payload, ttlSec = 3600) {
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSec };
  const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64u(JSON.stringify(body));
  const s = crypto.createHmac('sha256', secret()).update(h + '.' + p).digest('base64url');
  return { token: h + '.' + p + '.' + s, exp: body.exp };
}
export function verifyJwt(tok) {
  try {
    const [h, p, s] = String(tok).split('.');
    if (!h || !p || !s) return null;
    const e = crypto.createHmac('sha256', secret()).update(h + '.' + p).digest();
    const g = Buffer.from(s, 'base64url');
    if (e.length !== g.length || !crypto.timingSafeEqual(e, g)) return null;
    const body = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (!body.exp || body.exp < Date.now() / 1000) return null;
    return body;
  } catch { return null; }
}
export function randomToken() { return crypto.randomBytes(32).toString('base64url'); }
export function hmac(str) { return crypto.createHmac('sha256', secret()).update(str).digest('base64url'); }

/* claims از هدر Authorization؛ اگر JWT معتبر نبود => anon */
export function claimsOf(req, url) {
  const a = req.headers.authorization || '';
  const t = a.startsWith('Bearer ') ? a.slice(7) : (url && url.searchParams.get('t')) || '';
  const c = t ? verifyJwt(t) : null;
  return c && c.sub ? c : null;
}

export function ip(req) {
  const x = req.headers['x-forwarded-for'];
  return (x ? String(x).split(',')[0].trim() : req.socket.remoteAddress) || '?';
}

export async function readBody(req, limit = 30 * 1024 * 1024) {
  const chunks = []; let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > limit) throw new HttpError(413, 'حجم درخواست بیش از حد مجاز است');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
export async function readJson(req, limit) {
  const b = await readBody(req, limit);
  if (!b.length) return {};
  try { return JSON.parse(b.toString('utf8')); } catch { throw new HttpError(400, 'JSON نامعتبر'); }
}

export function send(res, status, data, headers = {}) {
  const body = typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, (k, v) => typeof v === 'bigint' ? Number(v) : v);
  res.writeHead(status, { 'Content-Type': typeof data === 'string' || Buffer.isBuffer(data) ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

/* ساده: محدودیت نرخ در حافظه */
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const a = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (a.length >= max) { hits.set(key, a); return false; }
  a.push(now); hits.set(key, a);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
  return true;
}
