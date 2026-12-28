import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export function hashFcmToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function encryptFcmToken(token: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}

export function decryptFcmToken(value: string, key: Buffer): string {
  const parts = value.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted FCM token');
  const [iv, tag, ciphertext] = parts.map((part) => Buffer.from(part, 'base64url'));
  if (!iv || iv.length !== 12 || !tag || tag.length !== 16 || !ciphertext || ciphertext.length > 4096) {
    throw new Error('Invalid encrypted FCM token');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
