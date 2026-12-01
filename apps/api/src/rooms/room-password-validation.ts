import { BadRequestException } from '@nestjs/common';

const MIN_PASSWORD_CODE_POINTS = 8;
const MAX_PASSWORD_CODE_POINTS = 128;
const MAX_PASSWORD_BYTES = MAX_PASSWORD_CODE_POINTS * 4;

export function passwordForUpdate(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') {
    throw new BadRequestException('Password must be null to clear it or a string from 8 to 128 characters.');
  }
  const length = Array.from(value).length;
  if (length < MIN_PASSWORD_CODE_POINTS || length > MAX_PASSWORD_CODE_POINTS || Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new BadRequestException('Room password must contain 8 to 128 characters.');
  }
  return value;
}

export function optionalRoomPassword(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new BadRequestException('Password must be a string.');
  if (
    Array.from(value).length === 0 ||
    Array.from(value).length > MAX_PASSWORD_CODE_POINTS ||
    Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_BYTES
  ) {
    throw new BadRequestException('Password must not exceed 128 characters.');
  }
  return value;
}
