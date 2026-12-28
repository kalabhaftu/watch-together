import { BadRequestException } from '@nestjs/common';
import { readLocalFileName, readPlaybackSource } from '../../../../packages/contracts/room-playback.js';
import type { PlaybackCommand } from './playback-contracts.js';
import { readPlaybackRequestId } from '../../../../packages/contracts/room-playback-request.js';
import { readRoomQueueMoveDirection, type RoomQueueMoveDirection } from '../../../../packages/contracts/room-queue-move.js';

type JsonObject = Record<string, unknown>;

export function playbackRequestId(value: unknown): string | undefined {
  const id = readPlaybackRequestId(value);
  if (id === null) throw new BadRequestException('requestId must be a version 4 UUID.');
  return id;
}

function asObject(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as JsonObject;
}

function stringField(body: JsonObject, field: string, maximumBytes: number, optional = false): string | undefined {
  const value = body[field];
  if (value === undefined && optional) return undefined;
  if (typeof value !== 'string' || value.length === 0 || Buffer.byteLength(value, 'utf8') > maximumBytes) {
    throw new BadRequestException(`${field} is required and must not exceed ${maximumBytes} UTF-8 bytes.`);
  }
  return value;
}

export function parsePlaybackCommand(value: unknown): PlaybackCommand {
  const body = asObject(value);
  const revision = body.expectedRevision;
  if (!Number.isSafeInteger(revision) || (revision as number) < 0) {
    throw new BadRequestException('expectedRevision must be a non-negative integer.');
  }
  const command = body.command;
  switch (command) {
    case 'load': {
      const source = readPlaybackSource(body.source, process.env.NODE_ENV === 'development');
      if (!source) throw new BadRequestException('source must be a valid URL or local-file fingerprint.');
      return {
        expectedRevision: revision as number,
        command,
        source,
        title: stringField(body, 'title', 480)!,
      };
    }
    case 'play':
    case 'pause':
      return { expectedRevision: revision as number, command };
    case 'seek':
      if (!Number.isSafeInteger(body.positionMs)) {
        throw new BadRequestException('positionMs must be a finite integer.');
      }
      return { expectedRevision: revision as number, command, positionMs: body.positionMs as number };
    case 'rate':
      if (typeof body.playbackRate !== 'number' || !Number.isFinite(body.playbackRate)) {
        throw new BadRequestException('playbackRate must be a finite number.');
      }
      return { expectedRevision: revision as number, command, playbackRate: body.playbackRate };
    case 'loop':
      if (typeof body.loop !== 'boolean') throw new BadRequestException('loop must be a boolean.');
      return { expectedRevision: revision as number, command, loop: body.loop };
    default:
      throw new BadRequestException('Playback command is invalid.');
  }
}

export function expectedRevision(value: unknown): number {
  const body = asObject(value);
  if (!Number.isSafeInteger(body.expectedRevision) || (body.expectedRevision as number) < 0) {
    throw new BadRequestException('expectedRevision must be a non-negative integer.');
  }
  return body.expectedRevision as number;
}

export function queueAddInput(value: unknown): { sourceUrl: string; title?: string; localFileName?: string } {
  const body = asObject(value);
  const localFileName = body.localFileName === undefined ? undefined : readLocalFileName(body.localFileName);
  if (localFileName === null) throw new BadRequestException('localFileName must be a valid file name.');
  return {
    sourceUrl: stringField(body, 'sourceUrl', 2_048)!,
    title: stringField(body, 'title', 480, true),
    ...(localFileName ? { localFileName } : {}),
  };
}

export function queueMoveInput(value: unknown): { direction: RoomQueueMoveDirection; expectedRevision: number } {
  const body = asObject(value);
  const direction = readRoomQueueMoveDirection(body.direction);
  if (!direction) {
    throw new BadRequestException('direction must be up, down, first, or last.');
  }
  return {
    direction,
    expectedRevision: expectedRevision(body),
  };
}
