import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';
import { asRoomObject, roomId } from './room-route-input.js';
import { RoomOwnershipService } from './room-ownership.service.js';

function targetUserId(value: unknown): string {
  const body = asRoomObject(value);
  if (
    Object.keys(body).length !== 1 ||
    typeof body.userId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.userId)
  ) {
    throw new BadRequestException('Send exactly one valid userId.');
  }
  return body.userId.toLowerCase();
}

@Controller('rooms')
export class RoomOwnershipController {
  constructor(
    private readonly auth: AuthService,
    private readonly ownership: RoomOwnershipService,
  ) {}

  @Patch(':id/owner')
  @HttpCode(HttpStatus.OK)
  async transfer(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.ownership.transfer(roomId(id), user.id, targetUserId(body)) };
  }
}
