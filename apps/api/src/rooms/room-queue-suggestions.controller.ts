import { Body, Controller, Delete, Get, HttpCode, HttpStatus, BadRequestException, Param, Post, Req } from '@nestjs/common';
import { isRoomQueueSuggestionId, readCreateRoomQueueSuggestionRequest } from '../../../../packages/contracts/room-queue-suggestions.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { normalizeRoomId } from './playback-validation.js';
import { RoomQueueSuggestionsService } from './room-queue-suggestions.service.js';

@Controller('rooms')
export class RoomQueueSuggestionsController {
  constructor(private readonly auth: AuthService, private readonly suggestions: RoomQueueSuggestionsService) {}

  private user(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }

  private suggestionId(value: string) {
    if (!isRoomQueueSuggestionId(value)) throw new BadRequestException('Queue suggestion identifier is invalid.');
    return value.toLowerCase();
  }

  @Get(':id/queue-suggestions')
  async list(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.user(request);
    return this.suggestions.list(normalizeRoomId(id), user.id);
  }

  @Post(':id/queue-suggestions')
  @HttpCode(HttpStatus.CREATED)
  async create(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.user(request);
    const input = readCreateRoomQueueSuggestionRequest(body, process.env.NODE_ENV === 'development');
    if (!input) throw new BadRequestException('Send a valid source URL and optional title.');
    return this.suggestions.create(normalizeRoomId(id), user.id, input);
  }

  @Delete(':id/queue-suggestions/:suggestionId')
  async remove(@Param('id') id: string, @Param('suggestionId') suggestionId: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.user(request);
    return this.suggestions.remove(normalizeRoomId(id), this.suggestionId(suggestionId), user.id);
  }

  @Post(':id/queue-suggestions/:suggestionId/approve')
  @HttpCode(HttpStatus.OK)
  async approve(@Param('id') id: string, @Param('suggestionId') suggestionId: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.user(request);
    return this.suggestions.approve(normalizeRoomId(id), this.suggestionId(suggestionId), user.id);
  }
}
