import { createHash, randomBytes } from 'node:crypto';
import { isRoomInviteToken } from '../../../../packages/contracts/room-invite-token.js';
import { hashOpaqueToken } from '../auth/crypto.js';

export function createRoomInviteToken(): string {
  return randomBytes(9).toString('base64url');
}

export function hashRoomInviteToken(token: string): string {
  if (!isRoomInviteToken(token)) throw new RangeError('Invalid invitation token.');
  if (token.length === 43) return hashOpaqueToken(token);
  const bytes = Buffer.from(token, 'base64url');
  try {
    if (![9, 16].includes(bytes.length) || bytes.toString('base64url') !== token) throw new RangeError('Invalid invitation token.');
    return createHash('sha256').update(bytes).digest('hex');
  } finally {
    bytes.fill(0);
  }
}
