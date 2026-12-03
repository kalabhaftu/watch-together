import type { ServerResponse } from 'node:http';
import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedDirectMessageBrowserOrigin,
  directMessageSessionFromCookie,
  type DirectMessageRequest,
} from './direct-message-request.js';
import { readDirectMessageIdentifier } from './direct-message-validation.js';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import { DirectMessageEventsHub, type DirectMessageRealtimeEvent } from './direct-message-events-hub.js';

type DirectMessageSseReply = { raw: ServerResponse; hijack(): void };

const STREAM_HEARTBEAT_MS = 25_000;
const STREAM_REVALIDATE_MS = 30_000;
const STREAM_MAX_LIFETIME_MS = 15 * 60_000;

@Controller('direct-messages')
export class DirectMessageEventsController {
  constructor(
    private readonly auth: AuthService,
    private readonly access: DirectMessageConversationAccessService,
    private readonly events: DirectMessageEventsHub,
  ) {}

  @Get('conversations/:id/events')
  async eventsStream(
    @Param('id') id: string,
    @Req() request: DirectMessageRequest,
    @Res() response: DirectMessageSseReply,
  ): Promise<void> {
    assertAllowedDirectMessageBrowserOrigin(request);
    const conversationId = readDirectMessageIdentifier(id, 'Conversation identifier');
    const sessionToken = directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName());
    const user = await this.auth.currentUser(sessionToken);
    let bootstrapping = true;
    let pendingTypingEvent: Extract<DirectMessageRealtimeEvent, { type: 'typing' }> | null = null;
    let pendingMessagesChanged = false;
    let pendingReadPositionChanged = false;
    const pendingMessageChanges = new Set<string>();
    let pendingMessageChangesOverflowed = false;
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
    const writeRealtimeEvent = (event: DirectMessageRealtimeEvent): void => {
      writeEvent(event.type, event.payload);
    };
    const writeHeartbeat = (): void => {
      if (closed || response.raw.destroyed || response.raw.writableEnded) return;
      if (!response.raw.write(': heartbeat\n\n')) cleanup();
    };

    const unsubscribe = this.events.subscribe(conversationId, user.id, (event) => {
      if (bootstrapping) {
        if (event.type === 'typing') pendingTypingEvent = event;
        else if (event.type === 'message-change') {
          if (event.payload.messageId === null) {
            pendingMessageChanges.clear();
            pendingMessageChangesOverflowed = true;
            return;
          }
          if (pendingMessageChangesOverflowed) return;
          if (pendingMessageChanges.has(event.payload.messageId)) return;
          if (pendingMessageChanges.size < 50) pendingMessageChanges.add(event.payload.messageId);
          else {
            pendingMessageChanges.clear();
            pendingMessageChangesOverflowed = true;
          }
        } else if (event.type === 'read-position-changed') pendingReadPositionChanged = true;
        else pendingMessagesChanged = true;
        return;
      }
      writeRealtimeEvent(event);
    });
    if (!unsubscribe) throw new HttpException('Too many direct-message event streams.', HttpStatus.TOO_MANY_REQUESTS);
    release = unsubscribe;
    response.raw.on('close', onDisconnect);
    if (response.raw.destroyed || response.raw.writableEnded) {
      cleanup();
      return;
    }

    try {
      // Subscribe before rechecking access so a message wake-up sent during authorization is not lost.
      await this.access.authorize(conversationId, user.id);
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
    if (pendingTypingEvent) writeRealtimeEvent(pendingTypingEvent);
    if (pendingMessagesChanged) writeEvent('messages-changed', { conversationId });
    if (pendingReadPositionChanged) writeEvent('read-position-changed', { conversationId });
    if (pendingMessageChangesOverflowed) {
      writeEvent('message-change', { conversationId, messageId: null });
    } else {
      for (const messageId of pendingMessageChanges) {
        writeEvent('message-change', { conversationId, messageId });
      }
    }

    heartbeat = setInterval(writeHeartbeat, STREAM_HEARTBEAT_MS);
    membershipCheck = setInterval(() => {
      if (closed || membershipCheckInFlight) return;
      membershipCheckInFlight = true;
      void this.auth.currentUser(sessionToken).then(async (currentUser) => {
        if (currentUser.id !== user.id) throw new Error('session changed');
        await this.access.authorize(conversationId, user.id);
      }).catch(() => {
        writeEvent('access-revoked', { message: 'Conversation is no longer available.' });
        cleanup();
      }).finally(() => { membershipCheckInFlight = false; });
    }, STREAM_REVALIDATE_MS);
    lifetime = setTimeout(cleanup, STREAM_MAX_LIFETIME_MS);
  }
}
