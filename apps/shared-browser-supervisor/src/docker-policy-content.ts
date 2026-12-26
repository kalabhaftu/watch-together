/** Verify the single regular file returned by Docker's container archive API. */
export function matchesPolicyArchive(archive: unknown, expected: Buffer): boolean {
  if (!Buffer.isBuffer(archive) || archive.length < 1024 || archive.length % 512 !== 0) return false;
  const header = archive.subarray(0, 512);
  const name = header.subarray(0, 100).toString('ascii').split('\0', 1)[0];
  const sizeText = header.subarray(124, 136).toString('ascii').replace(/[\0 ]+$/u, '');
  const type = header[156];
  if ((name !== 'policies.json' && name !== './policies.json') || !/^[0-7]+$/u.test(sizeText) ||
    (type !== 0 && type !== 0x30)) return false;
  const size = Number.parseInt(sizeText, 8);
  if (size !== expected.length || 512 + size > archive.length) return false;
  if (!archive.subarray(512, 512 + size).equals(expected)) return false;
  // A file archive must not contain additional entries.
  return archive.subarray(512 + size).every((byte) => byte === 0);
}
