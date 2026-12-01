import { BadRequestException } from '@nestjs/common';
import { asRoomObject } from './room-route-input.js';

export function roomFavoriteInput(value: unknown): boolean {
  const body = asRoomObject(value);
  if (Object.keys(body).length !== 1 || typeof body.favorite !== 'boolean') {
    throw new BadRequestException('Send exactly one favorite boolean.');
  }
  return body.favorite;
}
