import { basename, join } from 'node:path';
import { open, unlink } from 'node:fs/promises';
import {
  absolutePath, argumentsFor, assertDirectory, createDestination, createDirectories, filePath,
  pathsOverlap, readManifest, scanTree, transferFile,
} from './media-tooling.mjs';

async function main() {
  const args = argumentsFor(process.argv.slice(2), ['--backup', '--destination', '--confirm-directory', '--sha256']);
  const backup = absolutePath(args['--backup'], 'Backup directory');
  const destination = absolutePath(args['--destination'], 'Restore directory');
  const confirmation = absolutePath(args['--confirm-directory'], 'Confirmed directory');
  if (confirmation !== destination || !/^watch_restore_[a-z0-9_]{1,64}$/i.test(basename(destination))) {
    throw new Error('Confirm the exact absolute path of a new watch_restore_ directory.');
  }
  if (pathsOverlap(backup, destination)) throw new Error('Restore destination must be outside the backup.');
  const live = absolutePath(process.env.MEDIA_STORAGE_PATH, 'MEDIA_STORAGE_PATH');
  if (pathsOverlap(live, destination)) throw new Error('Restore destination must be outside live media storage.');
  await assertDirectory(backup);
  const manifest = await readManifest(backup, args['--sha256'].toLowerCase());
  const entries = manifest.files;
  const storage = join(backup, 'files');
  const tree = await scanTree(storage);
  const files = tree.files;
  if (JSON.stringify(tree.directories) !== JSON.stringify([...manifest.directories].sort())) {
    throw new Error('Backup directory list does not match the manifest.');
  }
  const byPath = new Map(files.map((file) => [file.path, file]));
  if (files.length !== entries.length) throw new Error('Backup file list does not match the manifest.');
  for (const entry of entries) {
    const file = byPath.get(entry.path);
    if (!file || file.size !== entry.size) throw new Error('Backup file list does not match the manifest.');
    await transferFile(filePath(storage, entry.path), null, { ...entry, signature: file.signature });
  }
  await createDestination(destination);
  const marker = join(destination, '.watch-restore-incomplete');
  const mark = await open(marker, 'wx', 0o600);
  await mark.close();
  await createDirectories(destination, manifest.directories);
  for (const entry of entries) {
    await transferFile(filePath(storage, entry.path), filePath(destination, entry.path), {
      ...entry, signature: byPath.get(entry.path).signature,
    });
  }
  await unlink(marker);
  console.log('Restored verified media into: ' + destination);
}

main().catch((error) => {
  console.error(error.message + ' An incomplete destination may remain.');
  process.exitCode = 1;
});
