import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Use the repository's installed Neko 3.2.0 and esbuild 0.25.12. The compiled
// asset is checked in so Android builds do not need Node or network access.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const require = createRequire(import.meta.url);
const esbuild = require(path.join(root, 'node_modules/.pnpm/esbuild@0.25.12/node_modules/esbuild'));
if (esbuild.version !== '0.25.12') throw new Error('Unexpected esbuild version');
const webRequire = createRequire(path.join(root, 'apps/web/package.json'));
const installedEntry = webRequire.resolve('@m1k1o/neko');
const installedPackage = path.resolve(path.dirname(installedEntry), '..');
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--neko-package-dir')) {
  throw new Error('Usage: node build.mjs [--neko-package-dir <patched package directory>]');
}
const nekoPackage = args.length ? path.resolve(args[1]) : installedPackage;
const metadata = JSON.parse(readFileSync(path.join(nekoPackage, 'package.json'), 'utf8'));
const transport = readFileSync(path.join(nekoPackage, 'dist/transport/webrtc.js'), 'utf8');
if (metadata.name !== '@m1k1o/neko' || metadata.version !== '3.2.0' ||
    !transport.includes('Combine separately signaled or streamless remote tracks.')) {
  throw new Error('Neko 3.2.0 must include the repository patch. Restore the pinned Web dependencies before building.');
}
await esbuild.build({
  entryPoints: [path.join(here, 'viewer-entry.js')],
  outfile: path.join(root, 'apps/android/app/src/main/assets/neko-viewer.js'),
  nodePaths: [path.join(root, 'apps/web/node_modules'), path.resolve(installedPackage, '../..')],
  plugins: [{
    name: 'patched-neko',
    setup(build) {
      build.onResolve({ filter: /^@m1k1o\/neko$/ }, () => ({ path: path.join(nekoPackage, 'dist/index.js') }));
    },
  }],
  bundle: true, minify: true, format: 'iife', platform: 'browser',
  legalComments: 'eof',
});
