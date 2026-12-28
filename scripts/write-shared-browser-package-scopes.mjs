import { stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const outputArgument = process.argv[2];
if (!outputArgument || process.argv.length !== 3) {
  throw new Error('Provide the compiled shared-browser output directory.');
}

const output = resolve(outputArgument);
const contracts = join(output, 'packages', 'contracts');
if (!(await stat(contracts)).isDirectory()) {
  throw new Error('The compiled shared-browser contracts directory is missing.');
}

// NodeNext emits the applications as ESM and the workspace contracts as CommonJS.
await writeFile(join(output, 'package.json'), '{"type":"module"}\n');
await writeFile(join(contracts, 'package.json'), '{"type":"commonjs"}\n');
// Shared transport is emitted as CommonJS under the workspace package scope.
const transport = join(output, 'packages', 'shared-browser-transport');
if (await stat(transport).then((entry) => entry.isDirectory(), () => false)) {
  await writeFile(join(transport, 'package.json'), '{"type":"commonjs"}\n');
}
