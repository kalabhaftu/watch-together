import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Use the repository's installed Neko 3.2.0 and esbuild 0.25.12. The compiled
// asset is checked in so Android builds do not need Node or network access.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const require = createRequire(import.meta.url);
const esbuild = require(path.join(root, 'node_modules/.pnpm/esbuild@0.25.12/node_modules/esbuild'));
if (esbuild.version !== '0.25.12') throw new Error('Unexpected esbuild version');
await esbuild.build({
  entryPoints: [path.join(here, 'viewer-entry.js')],
  outfile: path.join(root, 'apps/android/app/src/main/assets/neko-viewer.js'),
  nodePaths: [path.join(root, 'apps/web/node_modules')],
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  legalComments: 'eof',
});
