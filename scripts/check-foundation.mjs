import { access, readFile } from 'node:fs/promises';

const required = ['README.md', 'AGENTS.md', 'docs/PROGRESS.md', 'docs/ROADMAP.md', '.env.example', 'pnpm-workspace.yaml'];
for (const file of required) await access(new URL(`../${file}`, import.meta.url));
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
if (!manifest.private || !manifest.packageManager?.startsWith('pnpm@')) {
  throw new Error('Root workspace must be private and pin pnpm.');
}
console.log('Foundation files and root manifest verified.');
