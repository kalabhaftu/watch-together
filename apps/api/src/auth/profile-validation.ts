import { BadRequestException } from '@nestjs/common';

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

export function normalizeUsername(value: string): string {
  const username = value.trim().toLowerCase();
  if (!USERNAME_PATTERN.test(username)) {
    throw new BadRequestException('Username must be 3–24 characters using letters, numbers, and underscores.');
  }
  return username;
}

export function normalizeDisplayName(value: string): string {
  const displayName = value.trim();
  if (displayName.length < 1 || displayName.length > 50 || Buffer.byteLength(displayName, 'utf8') > 200) {
    throw new BadRequestException('Display name must be 1–50 characters.');
  }
  return displayName;
}
