import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const TICKET_LIFETIME_MS = 10 * 60_000;
const DOMAIN = 'watchparty:subtitle-download:v1';

export function subtitleSigningKey(): Buffer | null {
  const value = process.env.SUBTITLE_SEARCH_SIGNING_KEY?.trim() ?? '';
  if (!/^[A-Za-z0-9_-]{43}$/u.test(value)) return null;
  const key = Buffer.from(value, 'base64url');
  return key.length === 32 && key.toString('base64url') === value ? key : null;
}

function signature(key: Buffer, userId: string, payload: string): Buffer {
  return createHmac('sha256', key).update(JSON.stringify([DOMAIN, userId, payload])).digest();
}

export function issueSubtitleDownloadTicket(key: Buffer, userId: string, fileId: number, language: string): string {
  const payload = Buffer.from(JSON.stringify([fileId, language, Date.now() + TICKET_LIFETIME_MS, randomBytes(8).toString('base64url')]))
    .toString('base64url');
  return payload + '.' + signature(key, userId, payload).toString('base64url');
}

export function readSubtitleDownloadTicket(key: Buffer, userId: string, fileId: number, ticket: string): string | null {
  const parts = ticket.split('.');
  if (parts.length !== 2) return null;
  const [payload, encodedMac] = parts;
  if (!payload || !encodedMac || !/^[A-Za-z0-9_-]{1,192}$/u.test(payload) || !/^[A-Za-z0-9_-]{43}$/u.test(encodedMac)) return null;
  const mac = Buffer.from(encodedMac, 'base64url');
  const expected = signature(key, userId, payload);
  if (mac.length !== expected.length || !timingSafeEqual(mac, expected)) return null;
  try {
    const bytes = Buffer.from(payload, 'base64url');
    if (bytes.toString('base64url') !== payload || mac.toString('base64url') !== encodedMac) return null;
    const data: unknown = JSON.parse(bytes.toString('utf8'));
    if (!Array.isArray(data) || data.length !== 4 || data[0] !== fileId || typeof data[1] !== 'string' ||
      !/^[a-z]{2,3}(?:-[a-z]{2})?$/u.test(data[1]) || !Number.isSafeInteger(data[2]) ||
      data[2] <= Date.now() || data[2] > Date.now() + TICKET_LIFETIME_MS ||
      typeof data[3] !== 'string' || !/^[A-Za-z0-9_-]{11}$/u.test(data[3])) return null;
    return data[1];
  } catch { return null; }
}
