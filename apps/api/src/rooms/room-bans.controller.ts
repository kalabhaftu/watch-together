import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { roomBanPageInput } from './room-ban-input.js';
import { RoomBansService } from './room-bans.service.js';
import type { RoomBanPage } from '../../../../packages/contracts/room-bans.js';

function bannedUserId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Account identifier is invalid.');
  }
  return value.toLowerCase();
}

@Controller('rooms')
export class RoomBansController {
  constructor(
    private readonly auth: AuthService,
    private readonly bans: RoomBansService,
  ) {}

  @Get(':id/bans')
  async list(
    @Param('id') id: string,
    @Query('limit') limit: string | undefined,
    @Query('cursor') cursor: string | undefined,
    @Req() request: SessionRequest,
  ): Promise<RoomBanPage> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.bans.list(roomId(id), user.id, roomBanPageInput(limit, cursor));
  }

  @Post(':id/bans/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async ban(
    @Param('id') id: string,
    @Param('userId') requestedUserId: string,
    @Req() request: SessionRequest,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.bans.ban(roomId(id), user.id, bannedUserId(requestedUserId));
  }

  @Delete(':id/bans/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async unban(
    @Param('id') id: string,
    @Param('userId') requestedUserId: string,
    @Req() request: SessionRequest,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.bans.unban(roomId(id), user.id, bannedUserId(requestedUserId));
  }
}
