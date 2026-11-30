import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';

const SCRYPT_N = 1 << 17;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_BYTES = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_MAXMEM_BYTES = 256 * 1024 * 1024;
const MAX_PASSWORD_BYTES = 1024;
const OPAQUE_TOKEN_BYTES = 32;
const MAX_SCRYPT_WAITERS = 8;

export class ScryptCapacityError extends Error {
  readonly code = 'SCRYPT_CAPACITY';

  constructor() {
    super('Password hashing capacity is temporarily full');
    this.name = 'ScryptCapacityError';
  }
}

const scryptWaiters: Array<() => void> = [];
let scryptActive = false;

async function acquireScryptPermit(): Promise<() => void> {
  if (!scryptActive) {
    scryptActive = true;
    return releaseScryptPermit;
  }
  if (scryptWaiters.length >= MAX_SCRYPT_WAITERS) throw new ScryptCapacityError();

  await new Promise<void>((resolve) => scryptWaiters.push(resolve));
  return releaseScryptPermit;
}

function releaseScryptPermit(): void {
  const next = scryptWaiters.shift();
  if (next) next();
  else scryptActive = false;
}

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return acquireScryptPermit().then(async (release) => {
    try {
      return await new Promise<Buffer>((resolve, reject) => {
        scryptCallback(
          password,
          salt,
          SCRYPT_KEY_BYTES,
          {
            N: SCRYPT_N,
            r: SCRYPT_R,
            p: SCRYPT_P,
            maxmem: SCRYPT_MAXMEM_BYTES,
          },
          (error, derivedKey) => {
            if (error) reject(error);
            else resolve(derivedKey);
          },
        );
      });
    } finally {
      release();
    }
  });
}

function assertPasswordSize(password: string): void {
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new RangeError(`Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`);
  }
}

function decodeCanonicalBase64Url(value: unknown, expectedBytes: number): Buffer | null {
  if (typeof value !== 'string') return null;
  const expectedCharacters = Math.ceil((expectedBytes * 8) / 6);
  if (value.length !== expectedCharacters) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.length === expectedBytes && decoded.toString('base64url') === value
    ? decoded
    : null;
}

/**
 * Hash a password for storage. Callers must enforce the product's password
 * policy, including its minimum length, and rate-limit authentication attempts.
 */
export async function hashPassword(password: string): Promise<string> {
  assertPasswordSize(password);
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const key = await derivePasswordKey(password, salt);
  try {
    return [
      'scrypt',
      '1',
      String(SCRYPT_N),
      String(SCRYPT_R),
      String(SCRYPT_P),
      salt.toString('base64url'),
      key.toString('base64url'),
    ].join('$');
  } finally {
    key.fill(0);
  }
}

/** Return false for malformed or unsupported stored hashes without throwing. */
export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof encodedHash !== 'string' || encodedHash.length > 256) {
    return false;
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) return false;

  const parts = encodedHash.split('$');
  if (
    parts.length !== 7 ||
    parts[0] !== 'scrypt' ||
    parts[1] !== '1' ||
    parts[2] !== String(SCRYPT_N) ||
    parts[3] !== String(SCRYPT_R) ||
    parts[4] !== String(SCRYPT_P)
  ) {
    return false;
  }

  const salt = decodeCanonicalBase64Url(parts[5], SCRYPT_SALT_BYTES);
  const expectedKey = decodeCanonicalBase64Url(parts[6], SCRYPT_KEY_BYTES);
  if (!salt || !expectedKey) return false;

  const actualKey = await derivePasswordKey(password, salt);
  try {
    return timingSafeEqual(actualKey, expectedKey);
  } finally {
    actualKey.fill(0);
    expectedKey.fill(0);
  }
}

/**
 * Create a high-entropy token. Persist only hashOpaqueToken(token), and deliver
 * the raw value only through an HTTPS-only, HttpOnly cookie or verification link.
 */
export function createOpaqueToken(): string {
  return randomBytes(OPAQUE_TOKEN_BYTES).toString('base64url');
}

/** Hash a token for database lookup. The token must be a canonical token from createOpaqueToken(). */
export function hashOpaqueToken(token: string): string {
  const decoded = decodeCanonicalBase64Url(token, OPAQUE_TOKEN_BYTES);
  if (!decoded) {
    throw new RangeError('Token must be a canonical 256-bit base64url value');
  }
  try {
    return createHash('sha256').update(decoded).digest('hex');
  } finally {
    decoded.fill(0);
  }
}
