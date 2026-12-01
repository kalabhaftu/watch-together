import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const SALT_BYTES = 16;
const DERIVED_KEY_BYTES = 64;
const SCRYPT_COST = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const HASH_PREFIX = 'scrypt$v1$';

export async function hashRoomPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt);
  return `${HASH_PREFIX}${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyRoomPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt' || parts[1] !== 'v1') return false;

  const salt = Buffer.from(parts[2] ?? '', 'base64url');
  const expected = Buffer.from(parts[3] ?? '', 'base64url');
  if (
    salt.length !== SALT_BYTES ||
    expected.length !== DERIVED_KEY_BYTES ||
    salt.toString('base64url') !== parts[2] ||
    expected.toString('base64url') !== parts[3]
  ) {
    return false;
  }

  const actual = await deriveKey(password, salt);
  return timingSafeEqual(actual, expected);
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, DERIVED_KEY_BYTES, SCRYPT_COST, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    });
  });
}
