import { timingSafeEqual } from 'node:crypto';
import { constants, openSync, closeSync, fstatSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';

export function readPrivateProxyToken(path: unknown): string {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('Invalid private proxy configuration.');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 || stat.size > 128) throw new Error('Invalid private proxy configuration.');
    const token = readFileSync(fd, 'utf8').trim();
    if (!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/u.test(token) || Buffer.from(token, 'base64url').toString('base64url') !== token) {
      throw new Error('Invalid private proxy configuration.');
    }
    return token;
  } finally { closeSync(fd); }
}

export function matchesPrivateProxyToken(actual: unknown, expected: string): boolean {
  if (typeof actual !== 'string' || actual.length !== expected.length) return false;
  const supplied = Buffer.from(actual), required = Buffer.from(expected);
  return supplied.length === required.length && timingSafeEqual(supplied, required);
}
