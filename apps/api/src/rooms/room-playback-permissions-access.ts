import { ForbiddenException } from '@nestjs/common';
import type { RoomPlaybackAccess } from './playback-room-access.js';
import type { PlaybackCommand } from './playback-contracts.js';

export function assertPlaybackCommandAllowed(
  room: RoomPlaybackAccess,
  userId: string,
  command: PlaybackCommand['command'],
): void {
  if (room.ownerId === userId) return;
  if (room.memberPlaybackEnabled && (
    command === 'play' || command === 'pause' || command === 'seek' || command === 'rate' || command === 'loop'
  )) return;
  throw new ForbiddenException('You do not have permission to perform this playback action.');
}
