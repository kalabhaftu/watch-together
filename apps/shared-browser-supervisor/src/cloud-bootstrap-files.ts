import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';

export async function readBootstrapPrivateFile(path: unknown, limit: number): Promise<Buffer> {
  if (typeof path !== 'string' || !isAbsolute(path) || await realpath(path) !== resolve(path)) {
    throw new Error('Invalid cloud bootstrap file.');
  }
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 || stat.size < 1 || stat.size > limit ||
        (process.getuid && stat.uid !== process.getuid())) throw new Error('Invalid cloud bootstrap file.');
    const data = await file.readFile();
    if (data.length !== stat.size) throw new Error('Invalid cloud bootstrap file.');
    return data;
  } finally { await file.close(); }
}

export async function assertBootstrapDirectory(path: string): Promise<void> {
  if (!isAbsolute(path) || await realpath(path) !== resolve(path)) throw new Error('Invalid cloud bootstrap directory.');
  const stat = await lstat(path);
  if (!stat.isDirectory() || (stat.mode & 0o077) !== 0 || (process.getuid && stat.uid !== process.getuid())) {
    throw new Error('Cloud bootstrap directory must be private and owned by the service.');
  }
}
