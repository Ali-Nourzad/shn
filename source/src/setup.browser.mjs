import { db } from './db.browser.mjs';
import { HttpError, readJson, send } from './util.browser.mjs';
import { importExport } from './import.browser.mjs';

export async function needsSetup() { return !(await db.query('select exists(select 1 from auth.users) u')).rows[0].u; }
export const setupToken = () => '';

export async function handleSetup(req, res, url, hooks) {
  const p = url.pathname;
  if (!(await needsSetup())) throw new HttpError(403, 'راه‌اندازی قبلاً انجام شده است');
  const body = await readJson(req);
  if (p === '/setup/api/status') return send(res, 200, { ok: true });
  if (p === '/setup/api/root') {
    const code = String(body.code || '').trim();
    if (code.length < 8) throw new HttpError(400, 'کد باید حداقل ۸ کاراکتر باشد');
    await db.query('select public.create_root($1, $2)', ['مدیر اصلی', code]);
    await hooks.afterSetup();
    return send(res, 200, { ok: true, code: code.toUpperCase() });
  }
  if (p === '/setup/api/import') {
    const log = await importExport(body.data, hooks.rewriteMedia);
    await db.query('delete from public.__changes');
    await hooks.afterSetup();
    return send(res, 200, { ok: true, log });
  }
  throw new HttpError(404, 'not found');
}
