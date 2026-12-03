import { BadRequestException } from '@nestjs/common';
import { isRoomBanCursor } from '../../../../packages/contracts/room-bans.js';

export type RoomBanPageInput = { limit: number; cursor?: string };

export function roomBanPageInput(limitValue?: string, cursorValue?: string): RoomBanPageInput {
  const limit = limitValue === undefined ? 50 : /^[1-9][0-9]*$/.test(limitValue) ? Number(limitValue) : Number.NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new BadRequestException('Room ban page limit is invalid.');
  }
  if (cursorValue !== undefined && !isRoomBanCursor(cursorValue)) {
    throw new BadRequestException('Room ban cursor is invalid.');
  }
  return { limit, ...(cursorValue ? { cursor: cursorValue.toLowerCase() } : {}) };
}
