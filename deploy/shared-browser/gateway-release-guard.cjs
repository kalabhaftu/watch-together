// Compare the complete gateway build, except for the one file the staging
// procedure can replace. This script also runs through `node -e` in Docker.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const [mode, root] = process.argv.slice(-2);
const client = 'apps/shared-browser-gateway/src/neko-admin-client.js';

function inventory(directory) {
  const result = {};
  function visit(relative) {
    const absolute = path.join(directory, relative);
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        visit(name);
      } else if (entry.isFile()) {
        if (name === client) continue;
        let contents = fs.readFileSync(path.join(directory, name));
        // TypeScript can emit different line endings on Windows and Linux.
        if (/\.(?:js|json)$/u.test(name)) contents = Buffer.from(contents.toString('utf8').replace(/\r\n/gu, '\n'));
        result[name] = createHash('sha256').update(contents).digest('hex');
      } else {
        throw new Error(`Unexpected non-regular build entry: ${name}`);
      }
    }
  }
  if (!fs.statSync(path.join(directory, client)).isFile()) throw new Error('Gateway client is missing.');
  visit('');
  return result;
}

if (!root || (mode !== 'manifest' && mode !== 'verify')) throw new Error('Expected manifest or verify and a build root.');
const actual = inventory(root);
if (mode === 'manifest') {
  process.stdout.write(JSON.stringify(actual));
} else {
  const expected = JSON.parse(fs.readFileSync(0, 'utf8'));
  const names = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  const differences = [...names].filter((name) => expected[name] !== actual[name]).sort();
  if (differences.length) {
    process.stderr.write(`Gateway build differs outside the staged client: ${differences.join(', ')}\n`);
    process.exitCode = 1;
  }
}
