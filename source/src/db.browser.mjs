export let db = null;
export function setDb(d) { db = d; catalog = null; }

export async function asRole(claims, fn) {
  return db.transaction(async (tx) => {
    const role = claims && claims.sub ? 'authenticated' : 'anon';
    await tx.exec('set local role ' + role);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true), set_config('request.jwt.claims', $3, true)",
      [(claims && claims.sub) || '', role, JSON.stringify(claims || {})]);
    return fn(tx);
  });
}
let catalog = null;
export function invalidateCatalog() { catalog = null; }
export async function getCatalog() {
  if (catalog) return catalog;
  const tables = {};
  const cols = await db.query("select table_name, column_name from information_schema.columns where table_schema = 'public' and table_name not like '\\_\\_%' order by table_name, ordinal_position");
  for (const r of cols.rows) (tables[r.table_name] ||= []).push(r.column_name);
  const fns = {};
  const pr = await db.query(`select p.proname name, p.proargnames argnames,
      array(select format_type(t, null) from unnest(p.proargtypes::oid[]) with ordinality u(t, o) order by o) argtypes,
      format_type(p.prorettype, null) ret, p.proretset retset
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f' and p.proname not like '\\_\\_%'`);
  for (const r of pr.rows) (fns[r.name] ||= []).push({ argnames: r.argnames || [], argtypes: r.argtypes || [], ret: r.ret, retset: r.retset });
  catalog = { tables, fns };
  return catalog;
}
export const qi = (s) => '"' + String(s).replace(/"/g, '""') + '"';
export function jsonSafe(v) { return JSON.stringify(v, (k, x) => typeof x === 'bigint' ? Number(x) : x); }
export const DATA_DIR = 'IndexedDB';
