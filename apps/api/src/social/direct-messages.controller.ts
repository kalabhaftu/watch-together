import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { DirectMessageHistoryService } from './direct-message-history.service.js';
import { DirectMessageMutationsService } from './direct-message-mutations.service.js';
import { DirectMessageSendService } from './direct-message-send.service.js';
import { DirectMessagesService } from './direct-messages.service.js';
import { readDirectMessageSearchQuery } from '../../../../packages/contracts/direct-message-search.js';
import {
  readDirectMessageConversationInput,
  readDirectMessageCreateInput,
  readDirectMessageChangesInput,
  readDirectMessageEditInput,
  readDirectMessageIdentifier,
  readDirectMessagePageInput,
} from './direct-message-validation.js';
import {
  assertAllowedDirectMessageBrowserOrigin,
  directMessageSessionFromCookie,
  type DirectMessageRequest,
} from './direct-message-request.js';

@Controller('direct-messages')
export class DirectMessagesController {
  constructor(
    private readonly auth: AuthService,
    private readonly conversations: DirectMessagesService,
    private readonly history: DirectMessageHistoryService,
    private readonly mutations: DirectMessageMutationsService,
    private readonly sending: DirectMessageSendService,
  ) {}

  @Get('conversations')
  async listConversations(@Req() request: DirectMessageRequest) {
    const user = await this.currentUser(request);
    return this.conversations.listConversations(user.id);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.CREATED)
  async createConversation(@Body() value: unknown, @Req() request: DirectMessageRequest) {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.currentUser(request);
    return this.conversations.createConversation(user.id, readDirectMessageConversationInput(value));
  }

  @Get('conversations/:id/messages')
  async listMessages(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @Req() request: DirectMessageRequest,
  ) {
    const user = await this.currentUser(request);
    return this.history.listMessages(
      readDirectMessageIdentifier(id, 'Conversation identifier'),
      user.id,
      readDirectMessagePageInput(query),
    );
  }

  @Get('conversations/:id/messages/search')
  async searchMessages(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @Req() request: DirectMessageRequest,
  ) {
    const user = await this.currentUser(request);
    const input = readDirectMessageSearchQuery(query);
    if (!input) throw new BadRequestException('Direct-message search parameters are invalid.');
    return this.history.searchMessages(
      readDirectMessageIdentifier(id, 'Conversation identifier'),
      user.id,
      input,
    );
  }

  @Get('conversations/:id/messages/changes')
  async getChangedMessages(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @Req() request: DirectMessageRequest,
  ) {
    const user = await this.currentUser(request);
    return this.history.getChangedMessages(
      readDirectMessageIdentifier(id, 'Conversation identifier'),
      user.id,
      readDirectMessageChangesInput(query),
    );
  }

  @Post('conversations/:id/messages')
  @HttpCode(HttpStatus.CREATED)
  async postMessage(
    @Param('id') id: string,
    @Body() value: unknown,
    @Req() request: DirectMessageRequest,
  ) {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readDirectMessageCreateInput(value);
    if (input.expectedAccountId !== undefined && input.expectedAccountId !== user.id.toLowerCase()) {
      throw new ConflictException({
        code: 'DIRECT_MESSAGE_ACCOUNT_CHANGED',
        message: 'The signed-in account changed. Review the pending message before retrying.',
      });
    }
    return this.sending.postMessage(
      readDirectMessageIdentifier(id, 'Conversation identifier'),
      user.id,
      {
        content: input.content,
        clientMessageId: input.clientMessageId,
        replyToMessageId: input.replyToMessageId,
        attachmentIds: input.attachmentIds,
      },
    );
  }

  @Patch('conversations/:id/messages/:messageId')
  async editMessage(
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Body() value: unknown,
    @Req() request: DirectMessageRequest,
  ) {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readDirectMessageEditInput(value);
    if (input.expectedAccountId !== undefined && input.expectedAccountId !== user.id.toLowerCase()) {
      throw new ConflictException({
        code: 'DIRECT_MESSAGE_ACCOUNT_CHANGED',
        message: 'The signed-in account changed. Review the message before editing.',
      });
    }
    return this.mutations.editMessage(
      readDirectMessageIdentifier(id, 'Conversation identifier'),
      readDirectMessageIdentifier(messageId, 'Message identifier'),
      user.id,
      input.content,
    );
  }

  @Delete('conversations/:id/messages/:messageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMessage(
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Req() request: DirectMessageRequest,
  ): Promise<void> {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.currentUser(request);
    await this.mutations.deleteMessage(
      readDirectMessageIdentifier(id, 'Conversation identifier'),
      readDirectMessageIdentifier(messageId, 'Message identifier'),
      user.id,
    );
  }

  private currentUser(request: DirectMessageRequest) {
    return this.auth.currentUser(
      directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
