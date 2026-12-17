import { db } from './db.mjs';
import { HttpError, signJwt, verifyJwt, readJson, send, claimsOf, ip, rateLimit, randomToken } from './util.mjs';

const ACCESS_TTL = 3600;

function publicUser(u) {
  return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.email_confirmed_at,
    app_metadata: u.raw_app_meta_data || {}, user_metadata: u.raw_user_meta_data || {}, created_at: u.created_at, updated_at: u.updated_at };
}

async function issue(u) {
  const { token, exp } = signJwt({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email,
    app_metadata: u.raw_app_meta_data || {}, user_metadata: u.raw_user_meta_data || {} }, ACCESS_TTL);
  const rt = randomToken();
  await db.query('insert into auth.refresh_tokens (token, user_id) values ($1, $2)', [rt, u.id]);
  await db.query("delete from auth.refresh_tokens where user_id = $1 and token not in (select token from auth.refresh_tokens where user_id = $1 order by created_at desc limit 8)", [u.id]);
  return { access_token: token, token_type: 'bearer', expires_in: ACCESS_TTL, expires_at: exp, refresh_token: rt, user: publicUser(u) };
}

const err = (status, msg) => new HttpError(status, msg, { code: status, msg, error_description: msg });

export async function handleAuth(req, res, url) {
  const p = url.pathname.replace(/^\/auth\/v1/, '');
  const m = req.method;
  if (m === 'OPTIONS') return send(res, 204, '');

  if (p === '/token' && m === 'POST') {
    const grant = url.searchParams.get('grant_type');
    const body = await readJson(req, 100_000);
    if (grant === 'password') {
      const email = String(body.email || '').trim().toLowerCase();
      const pass = String(body.password || '');
      if (!rateLimit('login:' + ip(req), 30, 10 * 60_000) || !rateLimit('login:' + email, 10, 10 * 60_000))
        throw err(429, 'تلاش‌های ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید');
      const r = await db.query(`select * from auth.users where lower(email) = $1 and encrypted_password = extensions.crypt($2, encrypted_password)
        and (banned_until is null or banned_until < now())`, [email, pass]);
      if (!r.rows.length) throw err(400, 'Invalid login credentials');
      const u = r.rows[0];
      await db.query('update auth.users set last_sign_in_at = now() where id = $1', [u.id]);
      return send(res, 200, await issue(u));
    }
    if (grant === 'refresh_token') {
      const t = String(body.refresh_token || '');
      const r = await db.query(`select u.* from auth.refresh_tokens t join auth.users u on u.id = t.user_id where t.token = $1 and not t.revoked
        and (u.banned_until is null or u.banned_until < now())`, [t]);
      if (!r.rows.length) throw err(400, 'Invalid Refresh Token');
      await db.query('delete from auth.refresh_tokens where token = $1', [t]);
      return send(res, 200, await issue(r.rows[0]));
    }
    throw err(400, 'grant_type نامعتبر');
  }

  if (p === '/signup' && m === 'POST') {
    const body = await readJson(req, 100_000);
    const email = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');
    if (!rateLimit('signup:' + ip(req), 20, 60 * 60_000)) throw err(429, 'تعداد ثبت‌نام از این شبکه زیاد است؛ بعداً تلاش کنید');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err(422, 'ایمیل نامعتبر است');
    if (pass.length < 6) throw err(422, 'Password should be at least 6 characters');
    const ex = await db.query('select 1 from auth.users where lower(email) = $1', [email]);
    if (ex.rows.length) throw err(422, 'User already registered');
    const meta = body.data && typeof body.data === 'object' ? body.data : {};
    const r = await db.query(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', $1, extensions.crypt($2, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, $3::jsonb, now(), now()) returning *`, [email, pass, JSON.stringify(meta)]);
    const u = r.rows[0];
    await db.query(`insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), $1::uuid, $3::text, jsonb_build_object('sub', $3::text, 'email', $2::text), 'email', now(), now(), now())`, [u.id, email, String(u.id)]);
    return send(res, 200, await issue(u));
  }

  if (p === '/logout' && m === 'POST') {
    const c = claimsOf(req);
    if (c) await db.query('delete from auth.refresh_tokens where user_id = $1', [c.sub]);
    return send(res, 204, '');
  }

  if (p === '/user' && m === 'GET') {
    const c = claimsOf(req);
    if (!c) throw err(401, 'invalid JWT');
    const r = await db.query('select * from auth.users where id = $1', [c.sub]);
    if (!r.rows.length) throw err(401, 'user not found');
    return send(res, 200, publicUser(r.rows[0]));
  }

  if (p === '/recover' && m === 'POST') {
    throw err(400, 'بازیابی رمز با ایمیل در این نسخه فعال نیست؛ از مدیر سایت بخواهید رمز را تغییر دهد');
  }
  throw err(404, 'not found');
}

/* ساخت/تغییر کاربر از سمت سرور (برای راه‌اندازی اولیه) */
export async function createUserRaw(email, pass, meta = {}) {
  const r = await db.query(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', $1, extensions.crypt($2, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, $3::jsonb, now(), now()) returning id`, [email, pass, JSON.stringify(meta)]);
  const id = r.rows[0].id;
  await db.query(`insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), $1::uuid, $3::text, jsonb_build_object('sub', $3::text, 'email', $2::text), 'email', now(), now(), now())`, [id, email, String(id)]);
  return id;
}
