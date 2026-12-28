import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = resolve('apps/web/.next');
const budgets = JSON.parse(await readFile(new URL('./web-asset-budgets.json', import.meta.url), 'utf8'));
const check = process.argv.includes('--check');
if (process.argv.slice(2).some((arg) => arg !== '--check')) throw new Error('Use --check or no arguments.');

let exceeded = false;
for (const [route, budget] of Object.entries(budgets.routes)) {
  const html = await readFile(join(root, 'server', 'app', budget.html), 'utf8');
  const urls = new Set();
  for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[A-Za-z0-9_./-]+\.(?:js|css))(?:\?[^"]*)?"/g)) {
    urls.add(match[1]);
  }
  if (!urls.size) throw new Error('No static assets found for ' + route + '.');
  const sizes = { js: 0, css: 0 };
  for (const url of urls) {
    if (url.split('/').includes('..')) throw new Error('Invalid asset path.');
    const file = join(root, url.slice('/_next/'.length));
    const bytes = await readFile(file);
    const kind = url.endsWith('.js') ? 'js' : 'css';
    sizes[kind] += gzipSync(bytes, { level: 9 }).byteLength;
  }
  console.log(route + '  JS ' + sizes.js + ' B  CSS ' + sizes.css + ' B  (' + urls.size + ' assets, gzip)');
  if (check && (sizes.js > budget.jsGzipBytes || sizes.css > budget.cssGzipBytes)) {
    console.error('Asset budget exceeded for ' + route + '.');
    exceeded = true;
  }
}
if (exceeded) process.exitCode = 1;
