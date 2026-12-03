import type { ServerResponse } from 'node:http';
import { Controller, Get, HttpException, HttpStatus, Req, Res } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedDirectMessageBrowserOrigin,
  directMessageSessionFromCookie,
  type DirectMessageRequest,
} from './direct-message-request.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';

type DirectMessageSseReply = { raw: ServerResponse; hijack(): void };

const STREAM_HEARTBEAT_MS = 25_000;
const SESSION_REVALIDATE_MS = 30_000;
const STREAM_MAX_LIFETIME_MS = 15 * 60_000;

@Controller('direct-messages')
export class DirectMessageAccountEventsController {
  constructor(
    private readonly auth: AuthService,
    private readonly events: DirectMessageEventsHub,
  ) {}

  @Get('events')
  async eventsStream(
    @Req() request: DirectMessageRequest,
    @Res() response: DirectMessageSseReply,
  ): Promise<void> {
    assertAllowedDirectMessageBrowserOrigin(request);
    const sessionToken = directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName());
    const user = await this.auth.currentUser(sessionToken);
    let closed = false;
    let hijacked = false;
    let heartbeat: NodeJS.Timeout | undefined;
    let sessionCheck: NodeJS.Timeout | undefined;
    let lifetime: NodeJS.Timeout | undefined;
    let sessionCheckInFlight = false;
    let release = () => {};

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      if (sessionCheck) clearInterval(sessionCheck);
      if (lifetime) clearTimeout(lifetime);
      response.raw.off('close', onDisconnect);
      release();
      if (hijacked && !response.raw.destroyed && !response.raw.writableEnded) response.raw.end();
    };
    const onDisconnect = () => cleanup();
    const writeEvent = (event: string, data: unknown): void => {
      if (closed || response.raw.destroyed || response.raw.writableEnded) return;
      if (!response.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) cleanup();
    };
    const writeHeartbeat = (): void => {
      if (closed || response.raw.destroyed || response.raw.writableEnded) return;
      if (!response.raw.write(': heartbeat\n\n')) cleanup();
    };

    const unsubscribe = this.events.subscribeAccount(user.id, (event) => {
      writeEvent('messages-changed', event.payload);
    });
    if (!unsubscribe) throw new HttpException('Too many direct-message event streams.', HttpStatus.TOO_MANY_REQUESTS);
    release = unsubscribe;
    response.raw.on('close', onDisconnect);
    if (response.raw.destroyed || response.raw.writableEnded) {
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
    if (!response.raw.write(': connected\n\n')) {
      cleanup();
      return;
    }
    heartbeat = setInterval(writeHeartbeat, STREAM_HEARTBEAT_MS);
    sessionCheck = setInterval(() => {
      if (closed || sessionCheckInFlight) return;
      sessionCheckInFlight = true;
      void this.auth.currentUser(sessionToken).then((currentUser) => {
        if (currentUser.id !== user.id) throw new Error('session changed');
      }).catch(() => {
        writeEvent('access-revoked', { message: 'Sign in again to continue receiving message updates.' });
        cleanup();
      }).finally(() => { sessionCheckInFlight = false; });
    }, SESSION_REVALIDATE_MS);
    lifetime = setTimeout(cleanup, STREAM_MAX_LIFETIME_MS);
  }
}
