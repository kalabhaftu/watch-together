import { BadRequestException } from '@nestjs/common';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../packages/contracts/room-messages.js';

export function validateRoomMessageContent(content: string): void {
  const characterCount = Array.from(content).length;
  if (
    !content.trim() ||
    content.includes('\u0000') ||
    characterCount > MAX_ROOM_MESSAGE_LENGTH ||
    Buffer.byteLength(content, 'utf8') > MAX_ROOM_MESSAGE_LENGTH * 4
  ) {
    throw new BadRequestException(`Message content must contain 1–${MAX_ROOM_MESSAGE_LENGTH} characters.`);
  }
}
