import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import type { RemoteNekoCredentials } from './remote-neko-transport.js';

const NAMES = ['SHARED_BROWSER_REMOTE_GATEWAY_CA_FILE', 'SHARED_BROWSER_REMOTE_GATEWAY_CERT_FILE',
  'SHARED_BROWSER_REMOTE_GATEWAY_KEY_FILE'] as const;

function readCredential(name: string): Buffer {
  const path = process.env[name]?.trim();
  if (!path || !isAbsolute(path)) throw new Error(`${name} must be an absolute private file path.`);
  let fd: number | undefined;
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 || stat.size < 1 || stat.size > 65_536) throw new Error();
    return readFileSync(fd);
  } catch { throw new Error(`${name} must point to a private, non-empty file.`); }
  finally { if (fd !== undefined) closeSync(fd); }
}

export function loadRemoteNekoCredentials(): RemoteNekoCredentials | undefined {
  if (!NAMES.some((name) => process.env[name]?.trim())) return undefined;
  return { ca: readCredential(NAMES[0]), cert: readCredential(NAMES[1]), key: readCredential(NAMES[2]) };
}
