import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { readRoomMessageReadIds, readRoomMessageReadRequest } from '../../../../packages/contracts/room-message-reads.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomMessageReadPositionsService } from './room-message-read-positions.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomMessageReadPositionsController {
  constructor(private readonly auth: AuthService, private readonly positions: RoomMessageReadPositionsService) {}

  private async userId(request: SessionRequest) {
    return (await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()))).id;
  }

  @Post(':id/message-reads')
  @HttpCode(200)
  async mark(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const input = readRoomMessageReadRequest(body);
    if (!input) throw new BadRequestException('A message and account identifier are required.');
    const userId = await this.userId(request);
    if (input.expectedAccountId !== userId) throw new ConflictException('The signed-in account changed.');
    return this.positions.mark(roomId(id), userId, input.messageId);
  }

  @Get(':id/message-reads')
  async receipts(@Param('id') id: string, @Query() query: unknown, @Req() request: SessionRequest) {
    if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length !== 1) {
      throw new BadRequestException('Message IDs are required.');
    }
    const ids = readRoomMessageReadIds((query as Record<string, unknown>).ids);
    if (!ids) throw new BadRequestException('Send 1 to 50 unique message IDs.');
    return this.positions.receipts(roomId(id), await this.userId(request), ids);
  }
}
