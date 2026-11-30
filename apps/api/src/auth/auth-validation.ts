import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_CHARACTERS = 12;
export const PASSWORD_MAX_BYTES = 1_024;

export function normalizeEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (email.length > 320 || !EMAIL_PATTERN.test(email)) {
    throw new BadRequestException('Enter a valid email address.');
  }
  return email;
}

export function validatePassword(password: string): void {
  if (Array.from(password).length < PASSWORD_MIN_CHARACTERS) {
    throw new BadRequestException(`Password must be at least ${PASSWORD_MIN_CHARACTERS} characters.`);
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new BadRequestException(`Password must not exceed ${PASSWORD_MAX_BYTES} UTF-8 bytes.`);
  }
}

export function emailRateLimitKey(email: string): string {
  return createHash('sha256').update(email).digest('hex');
}
