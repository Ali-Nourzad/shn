import { db, qi } from './db.browser.mjs';
import { HttpError } from './util.browser.mjs';

export async function importExport(data, rewrite) {
  if (!data || typeof data !== 'object' || !data.tables) throw new HttpError(400, 'فایل خروجی معتبر نیست');
  const order = ['auth.users', 'auth.identities', 'storage.buckets', 'storage.objects'];
  const rest = Object.keys(data.tables).filter((n) => !order.includes(n));
  const log = [];
  const rw = (v) => {
    if (typeof v === 'string') return rewrite(v);
    if (Array.isArray(v)) return v.map(rw);
    if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = rw(v[k]); return o; }
    return v;
  };
  await db.transaction(async (tx) => {
    await tx.exec('set local session_replication_role = replica');
    for (const full of [...order, ...rest]) {
      let rows = data.tables[full];
      if (!Array.isArray(rows) || !rows.length) continue;
      const [schema, table] = full.split('.');
      if (!['public', 'auth', 'storage'].includes(schema) || table.startsWith('__')) continue;
      const ex = await tx.query('select to_regclass($1) r', [qi(schema) + '.' + qi(table)]);
      if (!ex.rows[0].r) { log.push('رد شد (جدول وجود ندارد): ' + full); continue; }
      const cols = (await tx.query('select column_name c from information_schema.columns where table_schema = $1 and table_name = $2', [schema, table])).rows.map((r) => r.c);
      const keys = Object.keys(rows[0] || {}).filter((k) => cols.includes(k));
      rows = rows.map((r) => { const o = {}; for (const k of keys) o[k] = r[k]; return o; });
      if (schema === 'public' && (table === 'pages' || table === 'messages')) rows = rows.map(rw);
      const cl = keys.map(qi).join(', ');
      for (let i = 0; i < rows.length; i += 200)
        await tx.query(`insert into ${qi(schema)}.${qi(table)} (${cl}) select ${cl} from json_populate_recordset(null::${qi(schema)}.${qi(table)}, $1::json) on conflict do nothing`, [JSON.stringify(rows.slice(i, i + 200))]);
      log.push(`${full}: ${rows.length} ردیف`);
    }
  });
  return log;
}
