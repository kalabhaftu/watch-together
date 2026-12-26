import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';
import { RoomInviteManagementService } from './room-invite-management.service.js';
import { roomId } from './room-route-input.js';

function inviteId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Invite identifier is invalid.');
  }
  return value.toLowerCase();
}

@Controller('rooms')
export class RoomInviteManagementController {
  constructor(
    private readonly auth: AuthService,
    private readonly invites: RoomInviteManagementService,
  ) {}

  @Get(':id/invites')
  async list(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { invites: await this.invites.list(roomId(id), user.id) };
  }

  @Get(':id/invites/details')
  async listDetails(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { invites: await this.invites.listDetails(roomId(id), user.id) };
  }

  @Delete(':id/invites/:inviteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(
    @Param('id') id: string,
    @Param('inviteId') requestedInviteId: string,
    @Req() request: SessionRequest,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.invites.revoke(roomId(id), user.id, inviteId(requestedInviteId));
  }
}
