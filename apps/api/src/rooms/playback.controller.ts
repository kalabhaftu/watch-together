import type { ServerResponse } from 'node:http';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import type { PlaybackCommand, PlaybackService } from './playback.service.js';
import { PlaybackService as PlaybackServiceImpl } from './playback.service.js';
import { RoomEventHub, type RoomStreamEvent } from './room-event-hub.js';

type PlaybackRequest = {
  headers: {
    cookie?: string | string[];
    origin?: string | string[];
    'sec-fetch-site'?: string | string[];
  };
};

type PlaybackReply = {
  raw: ServerResponse;
  code(statusCode: number): PlaybackReply;
  send(payload: unknown): unknown;
  hijack(): void;
};

type JsonObject = Record<string, unknown>;

function sessionFromCookieHeader(cookieHeader: string | string[] | undefined, name: string): string | null {
  const header = typeof cookieHeader === 'string' ? cookieHeader : undefined;
  if (!header) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim() || null;
  }
  return null;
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

function roomId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Room identifier is invalid.');
  }
  return value.toLowerCase();
}

function itemId(value: string): string {
  return roomId(value);
}

function assertAllowedBrowserOrigin(request: PlaybackRequest): void {
  const originHeader = request.headers.origin;
  const fetchSiteHeader = request.headers['sec-fetch-site'];
  if (Array.isArray(originHeader) || Array.isArray(fetchSiteHeader)) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  const origin = originHeader;
  const fetchSite = fetchSiteHeader;
  if (origin === undefined) {
    if (fetchSite === 'cross-site') throw new ForbiddenException('Cross-site requests are not allowed.');
    return;
  }

  const allowedOrigins = new Set<string>();
  const configured = process.env.WEB_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000');
  if (configured) {
    try {
      const parsed = new URL(configured);
      const secureInProduction = process.env.NODE_ENV !== 'production' || parsed.protocol === 'https:';
      if (
        ['http:', 'https:'].includes(parsed.protocol) &&
        secureInProduction &&
        !parsed.username &&
        !parsed.password
      ) {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Invalid configuration fails closed for browser requests.
    }
  }
  if (process.env.NODE_ENV === 'development') {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  if (!allowedOrigins.has(parsedOrigin.origin) || origin !== parsedOrigin.origin || fetchSite === 'cross-site') {
    throw new ForbiddenException('Request origin is not allowed.');
  }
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
    private readonly eventHub: RoomEventHub,
  ) {}

  @Get(':id/playback')
  async getPlayback(@Param('id') id: string, @Req() request: PlaybackRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.getPlayback(roomId(id), user.id);
  }

  @Post(':id/playback/command')
  @HttpCode(HttpStatus.OK)
  async command(@Param('id') id: string, @Body() body: unknown, @Req() request: PlaybackRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.command(roomId(id), user.id, parsePlaybackCommand(body));
  }

  @Get(':id/queue')
  async getQueue(@Param('id') id: string, @Req() request: PlaybackRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.getQueue(roomId(id), user.id);
  }

  @Post(':id/queue')
  @HttpCode(HttpStatus.CREATED)
  async addQueueItem(@Param('id') id: string, @Body() body: unknown, @Req() request: PlaybackRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = queueAddInput(body);
    return this.playback.addQueueItem(roomId(id), user.id, input.sourceUrl, input.title);
  }

  @Post(':id/queue/next')
  @HttpCode(HttpStatus.OK)
  async nextQueueItem(@Param('id') id: string, @Body() body: unknown, @Req() request: PlaybackRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.nextQueueItem(roomId(id), user.id, expectedRevision(body));
  }

  @Post(':id/queue/:itemId/remove')
  @HttpCode(HttpStatus.OK)
  async removeQueueItem(
    @Param('id') id: string,
    @Param('itemId') queueItemId: string,
    @Body() body: unknown,
    @Req() request: PlaybackRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.removeQueueItem(roomId(id), user.id, itemId(queueItemId), expectedRevision(body));
  }

  @Post(':id/queue/:itemId/move')
  @HttpCode(HttpStatus.OK)
  async moveQueueItem(
    @Param('id') id: string,
    @Param('itemId') queueItemId: string,
    @Body() body: unknown,
    @Req() request: PlaybackRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const move = queueMoveInput(body);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.moveQueueItem(roomId(id), user.id, itemId(queueItemId), move.direction, move.expectedRevision);
  }

  @Get(':id/playback/events')
  async events(
    @Param('id') id: string,
    @Req() request: PlaybackRequest,
    @Res() response: PlaybackReply,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const validRoomId = roomId(id);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    const user = await this.auth.currentUser(sessionToken);

    let bootstrapping = true;
    const pending = new Map<RoomStreamEvent['event'], RoomStreamEvent>();
    let closed = false;
    let heartbeat: NodeJS.Timeout | undefined;
    let membershipCheck: NodeJS.Timeout | undefined;
    let lifetime: NodeJS.Timeout | undefined;
    let membershipCheckInFlight = false;
    let hijacked = false;
    let disconnected = false;
    let revoked = false;
    let release = () => {};
    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      if (membershipCheck) clearInterval(membershipCheck);
      if (lifetime) clearTimeout(lifetime);
      response.raw.off('close', onDisconnect);
      release();
      if (hijacked && !response.raw.destroyed && !response.raw.writableEnded) response.raw.end();
    };
    const onDisconnect = () => {
      disconnected = true;
      cleanup();
    };
    const writeEvent = (event: string, data: unknown, sequence?: number): void => {
      if (closed || response.raw.destroyed || response.raw.writableEnded) return;
      const frame = `${sequence === undefined ? '' : `id: ${sequence}\n`}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      if (!response.raw.write(frame)) cleanup();
    };

    const subscription = this.eventHub.subscribe(
      validRoomId,
      user.id,
      (event) => {
        if (bootstrapping) {
          const previous = pending.get(event.event);
          if (!previous || event.revision > previous.revision) pending.set(event.event, event);
          return;
        }
        writeEvent(event.event, event.data, event.sequence);
      },
      () => {
        revoked = true;
        if (hijacked) writeEvent('access-revoked', { message: 'Room access has ended.' });
        cleanup();
      },
    );
    if (!subscription) throw new HttpException('Too many room event streams.', HttpStatus.TOO_MANY_REQUESTS);
    release = subscription;
    // Attach disconnect handling before any database wait so bootstrap cannot leak a stream.
    response.raw.on('close', onDisconnect);
    if (response.raw.destroyed || response.raw.writableEnded) {
      cleanup();
      return;
    }

    let initial;
    try {
      // Subscribe first, then read state; changes during this read are buffered and version-filtered below.
      initial = await this.playback.streamState(validRoomId, user.id);
    } catch (error) {
      cleanup();
      throw error;
    }

    if (closed || response.raw.destroyed || response.raw.writableEnded) {
      if (revoked && !disconnected && !response.raw.destroyed && !response.raw.writableEnded) {
        response.code(HttpStatus.NOT_FOUND).send({ message: 'Room not found.' });
      }
      cleanup();
      return;
    }

    response.hijack();
    hijacked = true;
    response.raw.writeHead(HttpStatus.OK, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Cookie',
    });
    response.raw.flushHeaders();

    writeEvent('snapshot', { playback: initial.playback, serverTime: initial.serverTime });
    writeEvent('queue', {
      items: initial.items,
      revision: initial.revision,
      currentQueueItemId: initial.currentQueueItemId,
    });

    let playbackRevision = initial.playback?.revision ?? 0;
    let queueRevision = initial.revision;
    bootstrapping = false;
    const buffered = [...pending.values()].sort((left, right) => left.sequence - right.sequence);
    pending.clear();
    for (const event of buffered) {
      if (event.event === 'snapshot' && event.revision > playbackRevision) {
        playbackRevision = event.revision;
        writeEvent(event.event, event.data, event.sequence);
      } else if (event.event === 'queue' && event.revision > queueRevision) {
        queueRevision = event.revision;
        writeEvent(event.event, event.data, event.sequence);
      } else if (event.event === 'messages') {
        // Chat is durable in the message API; this event only prompts clients to fetch the delta.
        writeEvent(event.event, event.data, event.sequence);
      }
    }
    if (closed) return;

    heartbeat = setInterval(() => writeEvent('heartbeat', { serverTime: new Date() }), 25_000);
    // A member removed through another process can receive updates until this 30-second check.
    membershipCheck = setInterval(() => {
      if (closed || membershipCheckInFlight) return;
      membershipCheckInFlight = true;
      void this.auth.currentUser(sessionToken).then(async (currentUser) => {
        if (currentUser.id !== user.id) throw new Error('session changed');
        await this.playback.revalidateMembership(validRoomId, user.id);
      }).catch(() => {
        writeEvent('access-revoked', { message: 'Room access has ended.' });
        cleanup();
      }).finally(() => { membershipCheckInFlight = false; });
    }, 30_000);
    lifetime = setTimeout(cleanup, 15 * 60_000);
  }
}
