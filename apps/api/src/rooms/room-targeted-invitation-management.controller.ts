import {
  BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Query, Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomTargetedInvitationManagementService } from './room-targeted-invitation-management.service.js';

@Controller('rooms')
export class RoomTargetedInvitationManagementController {
  constructor(private readonly auth: AuthService, private readonly invitations: RoomTargetedInvitationManagementService) {}

  @Get(':id/targeted-invitations')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async list(@Param('id') id: string, @Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    rejectRequestParts(undefined, query);
    return this.invitations.list(roomId(id), user.id);
  }

  @Delete(':id/targeted-invitations/:invitationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(
    @Param('id') id: string, @Param('invitationId') invitationId: string,
    @Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectRequestParts(body, query);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invitationId)) {
      throw new BadRequestException('Invitation identifier is invalid.');
    }
    await this.invitations.revoke(roomId(id), user.id, invitationId.toLowerCase());
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }
}

function rejectRequestParts(body: unknown, query: unknown): void {
  for (const value of [body, query]) {
    if (value !== undefined && (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length > 0)) {
      throw new BadRequestException('This route does not accept request data.');
    }
  }
}
