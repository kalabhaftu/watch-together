import type { ServerResponse } from 'node:http';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  readDirectMessageTypingRequest,
  type DirectMessageTypingEvent,
} from '../../../../packages/contracts/direct-messages.js';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedDirectMessageBrowserOrigin,
  directMessageSessionFromCookie,
  type DirectMessageRequest,
} from './direct-message-request.js';
import { readDirectMessageIdentifier } from './direct-message-validation.js';
import { DirectMessageTypingHub } from './direct-message-typing-hub.js';
import { DirectMessageTypingService } from './direct-message-typing.service.js';

type DirectMessageSseReply = {
  raw: ServerResponse;
  code(statusCode: number): DirectMessageSseReply;
  send(payload: unknown): unknown;
  hijack(): void;
};

const STREAM_HEARTBEAT_MS = 25_000;
const STREAM_REVALIDATE_MS = 30_000;
const STREAM_MAX_LIFETIME_MS = 15 * 60_000;

@Controller('direct-messages')
export class DirectMessageTypingController {
  constructor(
    private readonly auth: AuthService,
    private readonly typing: DirectMessageTypingService,
    private readonly events: DirectMessageTypingHub,
  ) {}

  @Post('conversations/:id/typing')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setTyping(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: DirectMessageRequest,
  ): Promise<void> {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readDirectMessageTypingRequest(body);
    if (!input) throw new BadRequestException('Direct-message typing state is invalid.');
    await this.typing.setTyping(readDirectMessageIdentifier(id, 'Conversation identifier'), user.id, input.isTyping);
  }

  @Get('conversations/:id/events')
  async eventsStream(
    @Param('id') id: string,
    @Req() request: DirectMessageRequest,
    @Res() response: DirectMessageSseReply,
  ): Promise<void> {
    assertAllowedDirectMessageBrowserOrigin(request);
    const conversationId = readDirectMessageIdentifier(id, 'Conversation identifier');
    const sessionToken = this.sessionToken(request);
    const user = await this.auth.currentUser(sessionToken);
    let bootstrapping = true;
    let pendingTypingEvent: DirectMessageTypingEvent | null = null;
    let closed = false;
    let hijacked = false;
    let heartbeat: NodeJS.Timeout | undefined;
    let membershipCheck: NodeJS.Timeout | undefined;
    let lifetime: NodeJS.Timeout | undefined;
    let membershipCheckInFlight = false;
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
    const onDisconnect = () => cleanup();
    const writeEvent = (event: string, data: unknown): void => {
      if (closed || response.raw.destroyed || response.raw.writableEnded) return;
      if (!response.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) cleanup();
    };
    const writeHeartbeat = (): void => {
      if (closed || response.raw.destroyed || response.raw.writableEnded) return;
      if (!response.raw.write(': heartbeat\n\n')) cleanup();
    };

    const unsubscribe = this.events.subscribe(conversationId, user.id, (event) => {
      if (bootstrapping) {
        pendingTypingEvent = event;
        return;
      }
      writeEvent('typing', event);
    });
    if (!unsubscribe) throw new HttpException('Too many direct-message event streams.', HttpStatus.TOO_MANY_REQUESTS);
    release = unsubscribe;
    response.raw.on('close', onDisconnect);
    if (response.raw.destroyed || response.raw.writableEnded) {
      cleanup();
      return;
    }

    try {
      // Subscribe before rechecking access so any typing state sent during authorization is not lost.
      await this.typing.authorizeStream(conversationId, user.id);
    } catch (error) {
      cleanup();
      throw error;
    }
    if (closed || response.raw.destroyed || response.raw.writableEnded) {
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
    bootstrapping = false;
    if (pendingTypingEvent) {
      writeEvent('typing', pendingTypingEvent);
      pendingTypingEvent = null;
    }

    heartbeat = setInterval(writeHeartbeat, STREAM_HEARTBEAT_MS);
    membershipCheck = setInterval(() => {
      if (closed || membershipCheckInFlight) return;
      membershipCheckInFlight = true;
      void this.auth.currentUser(sessionToken).then(async (currentUser) => {
        if (currentUser.id !== user.id) throw new Error('session changed');
        await this.typing.authorizeStream(conversationId, user.id);
      }).catch(() => {
        writeEvent('access-revoked', { message: 'Conversation is no longer available.' });
        cleanup();
      }).finally(() => { membershipCheckInFlight = false; });
    }, STREAM_REVALIDATE_MS);
    lifetime = setTimeout(cleanup, STREAM_MAX_LIFETIME_MS);
  }

  private sessionToken(request: DirectMessageRequest): string | null {
    return directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName());
  }

  private currentUser(request: DirectMessageRequest) {
    return this.auth.currentUser(this.sessionToken(request));
  }
}
