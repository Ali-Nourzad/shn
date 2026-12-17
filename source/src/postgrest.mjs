import { asRole, getCatalog, qi, jsonSafe } from './db.mjs';
import { HttpError, readJson, claimsOf, send } from './util.mjs';

const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' };

function pgErr(e) {
  const code = e.code || '';
  let status = 400;
  if (code === '42501') status = 403;
  else if (code === '23505') status = 409;
  else if (code === '23503' || code === '23502' || code === '23514' || code === '22P02') status = 400;
  else if (code === '42P01' || code === '42883') status = 404;
  else if (code === 'PGRST116') status = 406;
  else if (/^(08|53|57|XX)/.test(code)) status = 500;
  return new HttpError(status, e.message, { code, message: e.message, details: e.detail || null, hint: e.hint || null });
}

function parseValue(op, v) { return v; }

function buildFilters(cat, table, url, params) {
  const cols = cat.tables[table];
  const where = [];
  for (const [k, raw] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    if (!cols.includes(k)) throw new HttpError(400, 'ستون نامعتبر: ' + k, { code: 'PGRST204', message: 'unknown column ' + k });
    const i = raw.indexOf('.');
    const op = i < 0 ? 'eq' : raw.slice(0, i);
    const val = i < 0 ? raw : raw.slice(i + 1);
    const c = qi(k);
    let neg = false, o = op, v = val;
    if (op === 'not') { neg = true; const j = val.indexOf('.'); o = val.slice(0, j); v = val.slice(j + 1); }
    let frag;
    if (o === 'is') {
      const lv = v.toLowerCase();
      frag = lv === 'null' ? `${c} is null` : lv === 'true' ? `${c} is true` : lv === 'false' ? `${c} is false` : null;
      if (!frag) throw new HttpError(400, 'فیلتر is نامعتبر');
      if (neg) frag = `not (${frag})`;
    } else if (o === 'in') {
      const m = v.match(/^\((.*)\)$/s);
      if (!m) throw new HttpError(400, 'فیلتر in نامعتبر');
      const items = [];
      m[1].replace(/"((?:[^"\\]|\\.)*)"|([^,]+)/g, (_, q, p) => { items.push(q !== undefined ? q.replace(/\\(.)/g, '$1') : p); return ''; });
      params.push(items);
      frag = `${c}::text = any($${params.length}::text[])`;
      if (neg) frag = `not (${frag})`;
    } else if (OPS[o]) {
      let pv = v;
      if (o === 'like' || o === 'ilike') pv = v.replace(/\*/g, '%');
      params.push(pv);
      frag = `${c}::text ${OPS[o] === '=' || OPS[o] === '<>' || o === 'like' || o === 'ilike' ? OPS[o] : OPS[o]} $${params.length}`;
      // مقایسهٔ عددی/زمانی برای gt/lt…: با cast به نوع ستون
      if (!['eq', 'neq', 'like', 'ilike'].includes(o)) frag = `${c} ${OPS[o]} $${params.length}::${cat.types[table][k]}`;
      else if (o === 'eq' || o === 'neq') frag = `${c} ${OPS[o]} $${params.length}::${cat.types[table][k]}`;
      if (neg) frag = `not (${frag})`;
    } else throw new HttpError(400, 'عملگر پشتیبانی‌نشده: ' + o);
    where.push(frag);
  }
  return where.length ? ' where ' + where.join(' and ') : '';
}

async function typeMap(cat) {
  return cat.types;
}

function selectList(cat, table, sel) {
  const cols = cat.tables[table];
  if (!sel || sel === '*') return '*';
  const out = [];
  for (let c of sel.split(',')) {
    c = c.trim(); if (!c) continue;
    if (c === '*') return '*';
    if (c.includes('(')) throw new HttpError(400, 'select تو در تو پشتیبانی نمی‌شود');
    if (!cols.includes(c)) throw new HttpError(400, 'ستون نامعتبر: ' + c, { code: '42703', message: 'column ' + c + ' does not exist' });
    out.push(qi(c));
  }
  return out.join(', ') || '*';
}

function orderBy(cat, table, o) {
  if (!o) return '';
  const cols = cat.tables[table];
  const parts = [];
  for (const it of o.split(',')) {
    const [c, ...mods] = it.trim().split('.');
    if (!cols.includes(c)) throw new HttpError(400, 'ستون نامعتبر برای مرتب‌سازی: ' + c);
    parts.push(qi(c) + (mods.includes('desc') ? ' desc' : ' asc') + (mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : ''));
  }
  return parts.length ? ' order by ' + parts.join(', ') : '';
}

export async function ensureTypes(cat, db) {
  if (cat.types) return;
  cat.types = {};
  const r = await db.query("select table_name t, column_name c, case when data_type = 'USER-DEFINED' then udt_name when data_type = 'ARRAY' then ltrim(udt_name, '_') || '[]' else data_type end ty from information_schema.columns where table_schema = 'public'");
  for (const x of r.rows) (cat.types[x.t] ||= {})[x.c] = x.ty;
}

export async function handleRest(req, res, url, db) {
  if (req.method === 'OPTIONS') return send(res, 204, '');
  const cat = await getCatalog();
  await ensureTypes(cat, db);
  const rel = decodeURIComponent(url.pathname.replace(/^\/rest\/v1\/?/, ''));
  const claims = claimsOf(req);
  const prefer = String(req.headers.prefer || '');
  const wantRep = /return=representation/.test(prefer);
  const wantObj = /vnd\.pgrst\.object\+json/.test(String(req.headers.accept || ''));
  const m = req.method;

  if (rel.startsWith('rpc/')) return handleRpc(req, res, rel.slice(4), claims, cat);
  if (!rel) return send(res, 200, { tables: Object.keys(cat.tables) });
  if (!cat.tables[rel]) throw new HttpError(404, 'relation "' + rel + '" does not exist', { code: '42P01', message: 'relation "' + rel + '" does not exist' });
  const table = rel;
  const params = [];
  let result;

  try {
    if (m === 'GET' || m === 'HEAD') {
      const sel = selectList(cat, table, url.searchParams.get('select'));
      const where = buildFilters(cat, table, url, params);
      const ord = orderBy(cat, table, url.searchParams.get('order'));
      let lim = parseInt(url.searchParams.get('limit') || '', 10);
      const off = parseInt(url.searchParams.get('offset') || '0', 10) || 0;
      const hdrRange = /^(\d+)-(\d*)$/.exec(String(req.headers.range || ''));
      let o2 = off;
      if (hdrRange) { o2 = +hdrRange[1]; if (hdrRange[2]) lim = +hdrRange[2] - o2 + 1; }
      const cap = 5000;
      const lm = Number.isFinite(lim) ? Math.min(lim, cap) : cap;
      result = await asRole(claims, async (tx) => {
        const r = await tx.query(`select ${sel} from public.${qi(table)}${where}${ord} limit ${lm} offset ${Math.max(0, o2)}`, params);
        return r.rows;
      });
      return respond(res, 200, result, wantObj);
    }

    if (m === 'POST') {
      const body = await readJson(req);
      const rows = Array.isArray(body) ? body : [body];
      if (!rows.length) return send(res, 201, wantRep ? [] : '');
      const onConflict = url.searchParams.get('on_conflict');
      const upsert = /resolution=(merge|ignore)-duplicates/.exec(prefer);
      const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      for (const k of keys) if (!cat.tables[table].includes(k)) throw new HttpError(400, 'ستون نامعتبر: ' + k, { code: 'PGRST204', message: 'Could not find the ' + k + ' column' });
      params.push(JSON.stringify(rows));
      const colList = keys.map(qi).join(', ');
      // json_populate_recordset برای ستون‌های حذف‌شده null می‌گذارد؛ پس ستون‌های واردشده را صریح می‌دهیم
      let sql = `insert into public.${qi(table)} (${colList}) select ${colList} from json_populate_recordset(null::public.${qi(table)}, $1::json)`;
      if (upsert) {
        const oc = (onConflict || '').split(',').filter(Boolean);
        if (oc.some((c) => !cat.tables[table].includes(c))) throw new HttpError(400, 'on_conflict نامعتبر');
        sql += oc.length ? ` on conflict (${oc.map(qi).join(', ')}) ` : ' on conflict ';
        sql += upsert[1] === 'ignore' ? 'do nothing' : 'do update set ' + keys.map((k) => `${qi(k)} = excluded.${qi(k)}`).join(', ');
      }
      sql += wantRep ? ' returning *' : '';
      result = await asRole(claims, async (tx) => (await tx.query(sql, params)).rows);
      return wantRep ? respond(res, 201, result, wantObj) : send(res, 201, '');
    }

    if (m === 'PATCH') {
      const body = await readJson(req);
      const keys = Object.keys(body);
      if (!keys.length) return send(res, 204, '');
      for (const k of keys) if (!cat.tables[table].includes(k)) throw new HttpError(400, 'ستون نامعتبر: ' + k, { code: 'PGRST204', message: 'Could not find the ' + k + ' column' });
      params.push(JSON.stringify(body));
      const nBase = params.length;
      const where = buildFilters(cat, table, url, params);
      // مقدارها با json_populate_record به نوع درست تبدیل می‌شوند
      const set = keys.map((k) => `${qi(k)} = (json_populate_record(null::public.${qi(table)}, $${nBase}::json)).${qi(k)}`).join(', ');
      const sql = `update public.${qi(table)} set ${set}${where}${wantRep ? ' returning *' : ''}`;
      result = await asRole(claims, async (tx) => (await tx.query(sql, params)).rows);
      return wantRep ? respond(res, 200, result, wantObj) : send(res, 204, '');
    }

    if (m === 'DELETE') {
      const where = buildFilters(cat, table, url, params);
      const sql = `delete from public.${qi(table)}${where}${wantRep ? ' returning *' : ''}`;
      result = await asRole(claims, async (tx) => (await tx.query(sql, params)).rows);
      return wantRep ? respond(res, 200, result, wantObj) : send(res, 204, '');
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw pgErr(e);
  }
  throw new HttpError(405, 'method not allowed');
}

function respond(res, status, rows, wantObj) {
  if (wantObj) {
    if (rows.length !== 1) throw new HttpError(406, 'JSON object requested, multiple (or no) rows returned', { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'The result contains ' + rows.length + ' rows' });
    return send(res, status, rows[0]);
  }
  return send(res, status, rows);
}

async function handleRpc(req, res, fn, claims, cat) {
  const defs = cat.fns[fn];
  if (!defs) throw new HttpError(404, 'function ' + fn + ' not found', { code: '42883', message: 'Could not find the function public.' + fn });
  const body = req.method === 'GET' ? {} : await readJson(req);
  const keys = Object.keys(body || {});
  const def = defs.find((d) => keys.every((k) => d.argnames.includes(k))) || defs[0];
  const params = [];
  const args = [];
  for (const k of keys) {
    const idx = def.argnames.indexOf(k);
    if (idx < 0) throw new HttpError(404, 'پارامتر نامعتبر ' + k, { code: '42883', message: 'Could not find the function public.' + fn + ' with parameter ' + k });
    const ty = def.argtypes[idx];
    let v = body[k];
    let ph;
    if (ty.endsWith('[]')) {
      params.push(v == null ? null : JSON.stringify(v));
      ph = `(select array_agg(x) from json_array_elements_text($${params.length}::json) x)::${ty}`;
      ph = `case when $${params.length}::text is null then null else (select coalesce(array_agg(x), '{}') from json_array_elements_text($${params.length}::json) x)::${ty} end`;
    } else if (ty === 'jsonb' || ty === 'json') {
      params.push(v == null ? null : JSON.stringify(v));
      ph = `$${params.length}::${ty}`;
    } else {
      params.push(v == null ? null : (typeof v === 'object' ? JSON.stringify(v) : String(v)));
      ph = `$${params.length}::${ty}`;
    }
    args.push(`${qi(k)} := ${ph}`);
  }
  try {
    const out = await asRole(claims, async (tx) => {
      const call = `public.${qi(fn)}(${args.join(', ')})`;
      if (def.ret === 'void') { await tx.query(`select ${call}`, params); return null; }
      if (def.retset || def.ret === 'record') {
        const r = await tx.query(`select coalesce(json_agg(t), '[]'::json) as j from ${call} t`, params);
        return r.rows[0].j;
      }
      const r = await tx.query(`select to_json(${call}) as j`, params);
      return r.rows[0].j;
    });
    return send(res, 200, typeof out === 'string' || out === null ? JSON.stringify(out) : out, { 'Content-Type': 'application/json; charset=utf-8' });
  } catch (e) {
    throw pgErr(e);
  }
}

export { pgErr };
