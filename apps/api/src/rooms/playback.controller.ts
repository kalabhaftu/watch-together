import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import type { PlaybackCommand, PlaybackService } from './playback.service.js';
import { PlaybackService as PlaybackServiceImpl } from './playback.service.js';
import { normalizeRoomId } from './playback-validation.js';

type JsonObject = Record<string, unknown>;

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

function parsePlaybackCommand(value: unknown): PlaybackCommand {
  const body = asObject(value);
  const expectedRevision = body.expectedRevision;
  if (!Number.isSafeInteger(expectedRevision) || (expectedRevision as number) < 0) {
    throw new BadRequestException('expectedRevision must be a non-negative integer.');
  }
  const command = body.command;
  switch (command) {
    case 'load':
      return {
        expectedRevision: expectedRevision as number,
        command,
        sourceUrl: stringField(body, 'sourceUrl', 2_048)!,
        title: stringField(body, 'title', 480)!,
      };
    case 'play':
    case 'pause':
      return { expectedRevision: expectedRevision as number, command };
    case 'seek':
      if (!Number.isSafeInteger(body.positionMs)) {
        throw new BadRequestException('positionMs must be a finite integer.');
      }
      return { expectedRevision: expectedRevision as number, command, positionMs: body.positionMs as number };
    case 'rate':
      if (typeof body.playbackRate !== 'number' || !Number.isFinite(body.playbackRate)) {
        throw new BadRequestException('playbackRate must be a finite number.');
      }
      return { expectedRevision: expectedRevision as number, command, playbackRate: body.playbackRate };
    case 'loop':
      if (typeof body.loop !== 'boolean') throw new BadRequestException('loop must be a boolean.');
      return { expectedRevision: expectedRevision as number, command, loop: body.loop };
    default:
      throw new BadRequestException('Playback command is invalid.');
  }
}

function expectedRevision(value: unknown): number {
  const body = asObject(value);
  if (!Number.isSafeInteger(body.expectedRevision) || (body.expectedRevision as number) < 0) {
    throw new BadRequestException('expectedRevision must be a non-negative integer.');
  }
  return body.expectedRevision as number;
}

function queueAddInput(value: unknown): { sourceUrl: string; title?: string } {
  const body = asObject(value);
  return {
    sourceUrl: stringField(body, 'sourceUrl', 2_048)!,
    title: stringField(body, 'title', 480, true),
  };
}

function queueMoveInput(value: unknown): { direction: 'up' | 'down'; expectedRevision: number } {
  const body = asObject(value);
  if (body.direction !== 'up' && body.direction !== 'down') {
    throw new BadRequestException('direction must be up or down.');
  }
  return {
    direction: body.direction,
    expectedRevision: expectedRevision(body),
  };
}

@Controller('rooms')
export class PlaybackController {
  constructor(
    private readonly auth: AuthService,
    private readonly playback: PlaybackServiceImpl,
  ) {}

  @Get(':id/playback')
  async getPlayback(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.getPlayback(normalizeRoomId(id), user.id);
  }

  @Post(':id/playback/command')
  @HttpCode(HttpStatus.OK)
  async command(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.command(normalizeRoomId(id), user.id, parsePlaybackCommand(body));
  }

  @Get(':id/queue')
  async getQueue(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.getQueue(normalizeRoomId(id), user.id);
  }

  @Post(':id/queue')
  @HttpCode(HttpStatus.CREATED)
  async addQueueItem(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = queueAddInput(body);
    return this.playback.addQueueItem(normalizeRoomId(id), user.id, input.sourceUrl, input.title);
  }

  @Post(':id/queue/next')
  @HttpCode(HttpStatus.OK)
  async nextQueueItem(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.nextQueueItem(normalizeRoomId(id), user.id, expectedRevision(body));
  }

  @Post(':id/queue/:itemId/remove')
  @HttpCode(HttpStatus.OK)
  async removeQueueItem(
    @Param('id') id: string,
    @Param('itemId') queueItemId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.removeQueueItem(normalizeRoomId(id), user.id, normalizeRoomId(queueItemId), expectedRevision(body));
  }

  @Post(':id/queue/:itemId/move')
  @HttpCode(HttpStatus.OK)
  async moveQueueItem(
    @Param('id') id: string,
    @Param('itemId') queueItemId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const move = queueMoveInput(body);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.moveQueueItem(normalizeRoomId(id), user.id, normalizeRoomId(queueItemId), move.direction, move.expectedRevision);
  }
}
