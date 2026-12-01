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
import { RoomLockService } from './room-lock.service.js';

function requestedLockedState(value: unknown): boolean {
  const body = asRoomObject(value);
  if (Object.keys(body).length !== 1 || typeof body.locked !== 'boolean') {
    throw new BadRequestException('Send exactly one boolean locked field.');
  }
  return body.locked;
}

@Controller('rooms')
export class RoomLockController {
  constructor(
    private readonly auth: AuthService,
    private readonly locks: RoomLockService,
  ) {}

  @Patch(':id/lock')
  @HttpCode(HttpStatus.OK)
  async setLocked(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const locked = requestedLockedState(body);
    return { room: await this.locks.setLocked(roomId(id), user.id, locked) };
  }
}
