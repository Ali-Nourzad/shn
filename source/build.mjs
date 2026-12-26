import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const here = path.resolve('.');
const out = path.resolve('../site/app');
fs.mkdirSync(out, { recursive: true });

const alias = { util: 'util.browser.mjs', db: 'db.browser.mjs', storage: 'storage.browser.mjs', studio: 'studio.browser.mjs', setup: 'setup.browser.mjs' };
await build({
  entryPoints: ['src/engine.mjs'], bundle: true, format: 'esm', outfile: path.join(out, 'engine.js'), minify: true, target: 'es2020',
  external: ['/vendor/*'], loader: { '.sql': 'text' },
  plugins: [{ name: 'alias', setup(b) {
    b.onResolve({ filter: /^\.\/(util|db|storage|studio|setup)\.mjs$/ }, (a) => ({ path: path.join(here, 'src', alias[path.basename(a.path, '.mjs')]) }));
  } }],
});
console.log('engine built', fs.statSync(path.join(out, 'engine.js')).size);

// seed: دیتابیس خالی با اسکیما
const d = new PGlite({ extensions: { pgcrypto } });
await d.waitReady;
await d.exec(fs.readFileSync('src/bootstrap.sql', 'utf8'));
await d.exec(fs.readFileSync('schema/schema.sql', 'utf8'));
await d.exec(fs.readFileSync('src/capture.sql', 'utf8'));
await d.query("insert into public.__meta (k, v) values ('static', '1') on conflict do nothing");
const blob = await d.dumpDataDir('gzip');
fs.writeFileSync(path.join(out, 'seed.tgz'), Buffer.from(await blob.arrayBuffer()));
console.log('seed', fs.statSync(path.join(out, 'seed.tgz')).size);
await d.close();
