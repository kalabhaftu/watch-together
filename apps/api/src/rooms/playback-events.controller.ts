import type { ServerResponse } from 'node:http';
import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { PlaybackService } from './playback.service.js';
import { normalizeRoomId } from './playback-validation.js';
import { RoomEventHub, type RoomStreamEvent } from './room-event-hub.js';

type PlaybackReply = {
  raw: ServerResponse;
  code(statusCode: number): PlaybackReply;
  send(payload: unknown): unknown;
  hijack(): void;
};

// EventSource stops reconnecting after a non-200 response. A temporary relay
// outage uses an empty, retryable SSE response after membership is checked.
function retryRoomStream(response: PlaybackReply) {
  if (response.raw.destroyed || response.raw.writableEnded) return;
  response.hijack();
  response.raw.writeHead(HttpStatus.OK, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Cookie',
  });
  response.raw.end('retry: 5000\n\n');
}

@Controller('rooms')
export class PlaybackEventsController {
  constructor(
    private readonly auth: AuthService,
    private readonly playback: PlaybackService,
    private readonly eventHub: RoomEventHub,
  ) {}

  @Get(':id/playback/events')
  async events(
    @Param('id') id: string,
    @Req() request: SessionRequest,
    @Res() response: PlaybackReply,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const validRoomId = normalizeRoomId(id);
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    const user = await this.auth.currentUser(sessionToken);

    let bootstrapping = true;
    const pending = new Map<string, RoomStreamEvent>();
    let closed = false;
    let heartbeat: NodeJS.Timeout | undefined;
    let membershipCheck: NodeJS.Timeout | undefined;
    let lifetime: NodeJS.Timeout | undefined;
    let membershipCheckInFlight = false;
    let hijacked = false;
    let disconnected = false;
    let revoked = false;
    let unavailable = false;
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
    const writeStreamEvent = (event: RoomStreamEvent) => {
      if (event.event === 'typing' && event.excludedUserIds.has(user.id)) return;
      writeEvent(event.event, event.data, event.sequence);
    };

    let subscription: (() => void) | null;
    try {
      subscription = this.eventHub.subscribe(
        validRoomId,
        user.id,
        (event) => {
          if (event.event === 'typing' && event.excludedUserIds.has(user.id)) return;
          if (bootstrapping) {
            const key = event.event === 'typing'
              ? `typing:${event.data.userId}`
              : event.event;
            const previous = pending.get(key);
            if (!previous || event.revision > previous.revision) pending.set(key, event);
            return;
          }
          writeStreamEvent(event);
        },
        (reason) => {
          revoked = reason === 'revoked';
          unavailable = reason === 'unavailable';
          if (revoked && hijacked) writeEvent('access-revoked', { message: 'Room access has ended.' });
          cleanup();
        },
      );
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      await this.playback.revalidateMembership(validRoomId, user.id);
      retryRoomStream(response);
      return;
    }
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
      } else if (unavailable && !disconnected && !response.raw.destroyed && !response.raw.writableEnded) {
        retryRoomStream(response);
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
      } else if (event.event === 'message-change') {
        writeStreamEvent(event);
      } else if (event.event === 'members') {
        writeStreamEvent(event);
      } else if (event.event === 'typing') {
        writeStreamEvent(event);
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
      }).catch((error: unknown) => {
        if (error instanceof HttpException && [401, 403, 404].includes(error.getStatus())) {
          writeEvent('access-revoked', { message: 'Room access has ended.' });
        }
        cleanup();
      }).finally(() => { membershipCheckInFlight = false; });
    }, 30_000);
    lifetime = setTimeout(cleanup, 15 * 60_000);
  }
}
