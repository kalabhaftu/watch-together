import {
  BadRequestException,
  Controller,
  Delete,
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
import { roomId } from './room-route-input.js';
import { RoomMembersService } from './room-members.service.js';

function memberId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Member identifier is invalid.');
  }
  return value.toLowerCase();
}

@Controller('rooms')
export class RoomMembersController {
  constructor(
    private readonly auth: AuthService,
    private readonly members: RoomMembersService,
  ) {}

  @Delete(':id/members/:memberId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @Param('memberId') requestedMemberId: string,
    @Req() request: SessionRequest,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.members.remove(roomId(id), user.id, memberId(requestedMemberId));
  }
}
