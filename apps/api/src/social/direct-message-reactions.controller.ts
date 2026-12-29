import { BadRequestException, Body, Controller, Get, Param, Put, Query, Req } from '@nestjs/common';
import {
  isDirectMessageReactionMessageId,
  readDirectMessageReactionMutation,
} from '../../../../packages/contracts/direct-message-reactions.js';
import { AuthService } from '../auth/auth.service.js';
import { DirectMessageReactionsService } from './direct-message-reactions.service.js';
import { readDirectMessageIdentifier } from './direct-message-validation.js';
import {
  assertAllowedDirectMessageBrowserOrigin,
  directMessageSessionFromCookie,
  type DirectMessageRequest,
} from './direct-message-request.js';

function reactionMessageIds(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Choose 1 to 50 unique message identifiers.');
  }
  const query = value as Record<string, unknown>;
  if (Object.keys(query).length !== 1 || typeof query.messageIds !== 'string' || query.messageIds.length > 1_849) {
    throw new BadRequestException('Choose 1 to 50 unique message identifiers.');
  }
  const ids = query.messageIds.split(',');
  if (ids.length < 1 || ids.length > 50 || !ids.every(isDirectMessageReactionMessageId)) {
    throw new BadRequestException('Choose 1 to 50 unique message identifiers.');
  }
  const normalized = ids.map((id) => id.toLowerCase());
  if (new Set(normalized).size !== normalized.length) throw new BadRequestException('Message identifiers must be unique.');
  return normalized;
}

@Controller('direct-messages')
export class DirectMessageReactionsController {
  constructor(private readonly auth: AuthService, private readonly reactions: DirectMessageReactionsService) {}

  @Get('conversations/:conversationId/reactions')
  async list(@Param('conversationId') conversationId: string, @Query() query: unknown, @Req() request: DirectMessageRequest) {
    return this.listReactions(conversationId, query, request, false);
  }

  @Get('conversations/:conversationId/reactions-v2')
  async listExtended(@Param('conversationId') conversationId: string, @Query() query: unknown, @Req() request: DirectMessageRequest) {
    return this.listReactions(conversationId, query, request, true);
  }

  private async listReactions(conversationId: string, query: unknown, request: DirectMessageRequest, extended: boolean) {
    const user = await this.auth.currentUser(
      directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.reactions.list(readDirectMessageIdentifier(conversationId, 'Conversation identifier'), user.id, reactionMessageIds(query), extended);
  }

  @Put('conversations/:conversationId/messages/:messageId/reaction')
  async set(
    @Param('conversationId') conversationId: string, @Param('messageId') messageId: string,
    @Body() body: unknown, @Req() request: DirectMessageRequest,
  ) {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.auth.currentUser(
      directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const mutation = readDirectMessageReactionMutation(body);
    if (!mutation) throw new BadRequestException('Choose an allowed emoji and whether it is active.');
    return this.reactions.set(
      readDirectMessageIdentifier(conversationId, 'Conversation identifier'),
      readDirectMessageIdentifier(messageId, 'Message identifier'), user.id, mutation.emoji, mutation.active,
    );
  }
}
