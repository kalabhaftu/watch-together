import {
  absolutePath, argumentsFor, createDestination, createDirectories, filePath, pathsOverlap,
  scanTree, transferFile, writeManifest,
} from './media-tooling.mjs';
import { join } from 'node:path';

async function main() {
  const args = argumentsFor(process.argv.slice(2), ['--output']);
  const source = absolutePath(process.env.MEDIA_STORAGE_PATH, 'MEDIA_STORAGE_PATH');
  const destination = absolutePath(args['--output'], 'Backup destination');
  if (pathsOverlap(source, destination)) throw new Error('Backup destination must be outside media storage.');
  const tree = await scanTree(source);
  await createDestination(destination);
  const storage = join(destination, 'files');
  await createDestination(storage);
  await createDirectories(storage, tree.directories);
  const entries = [];
  for (const file of tree.files) {
    const sha256 = await transferFile(filePath(source, file.path), filePath(storage, file.path), file);
    entries.push({ path: file.path, size: file.size, sha256 });
  }
  // Detect additions, removals and modifications during the copy before publishing the manifest.
  const after = await scanTree(source);
  if (JSON.stringify(tree) !== JSON.stringify(after)) throw new Error('Media storage changed during backup.');
  const digest = await writeManifest(destination, entries, tree.directories);
  console.log('Backup created: ' + destination);
  console.log('Manifest SHA-256: ' + digest);
}

main().catch((error) => {
  console.error(error.message + ' An incomplete destination may remain.');
  process.exitCode = 1;
});
