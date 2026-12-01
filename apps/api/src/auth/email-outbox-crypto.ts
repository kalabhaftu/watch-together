import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { hashOpaqueToken } from './crypto.js';

const OUTBOX_AAD = Buffer.from('watch:auth-email-outbox:v1', 'utf8');
const TOKEN_BYTES = 32;
const NONCE_BYTES = 12;
const AUTH_TAG_BYTES = 16;

export class EmailOutboxKeyError extends Error {
  constructor() {
    super('The account email outbox encryption key is missing or invalid.');
    this.name = 'EmailOutboxKeyError';
  }
}

export type EncryptedEmailToken = {
  tokenCiphertext: string;
  tokenNonce: string;
  tokenAuthTag: string;
};

function encryptionKey(): Buffer {
  const encoded = process.env.AUTH_OUTBOX_ENCRYPTION_KEY?.trim();
  if (!encoded || !/^[A-Za-z0-9_-]{43}$/.test(encoded)) throw new EmailOutboxKeyError();
  const key = Buffer.from(encoded, 'base64url');
  if (key.length !== TOKEN_BYTES || key.toString('base64url') !== encoded) {
    key.fill(0);
    throw new EmailOutboxKeyError();
  }
  return key;
}

function decodeCanonical(value: string, expectedBytes: number): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encrypted account email payload.');
  const decoded = Buffer.from(value, 'base64url');
  if (decoded.length !== expectedBytes || decoded.toString('base64url') !== value) {
    decoded.fill(0);
    throw new Error('Invalid encrypted account email payload.');
  }
  return decoded;
}

export function encryptEmailToken(token: string): EncryptedEmailToken {
  hashOpaqueToken(token);
  const key = encryptionKey();
  const nonce = randomBytes(NONCE_BYTES);
  let ciphertext: Buffer | undefined;
  try {
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(OUTBOX_AAD);
    ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return {
      tokenCiphertext: ciphertext.toString('base64url'),
      tokenNonce: nonce.toString('base64url'),
      tokenAuthTag: cipher.getAuthTag().toString('base64url'),
    };
  } finally {
    key.fill(0);
    nonce.fill(0);
    ciphertext?.fill(0);
  }
}

export function decryptEmailToken(payload: EncryptedEmailToken): string {
  const key = encryptionKey();
  let nonce: Buffer | undefined;
  let ciphertext: Buffer | undefined;
  let authTag: Buffer | undefined;
  let plaintext: Buffer | undefined;
  try {
    nonce = decodeCanonical(payload.tokenNonce, NONCE_BYTES);
    ciphertext = decodeCanonical(payload.tokenCiphertext, 43);
    authTag = decodeCanonical(payload.tokenAuthTag, AUTH_TAG_BYTES);
    const decipher = createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAAD(OUTBOX_AAD);
    decipher.setAuthTag(authTag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const token = plaintext.toString('utf8');
    hashOpaqueToken(token);
    return token;
  } finally {
    key.fill(0);
    nonce?.fill(0);
    ciphertext?.fill(0);
    authTag?.fill(0);
    plaintext?.fill(0);
  }
}

export function validateEmailOutboxKey(): void {
  const key = encryptionKey();
  key.fill(0);
}
