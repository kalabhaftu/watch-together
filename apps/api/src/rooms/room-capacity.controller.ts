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
import { MAX_ROOM_MEMBERS } from './room-limits.js';
import { RoomCapacityService } from './room-capacity.service.js';
import { asRoomObject, roomId } from './room-route-input.js';

function requestedCapacity(value: unknown): number {
  const body = asRoomObject(value);
  if (
    Object.keys(body).length !== 1 ||
    typeof body.maxMembers !== 'number' ||
    !Number.isInteger(body.maxMembers) ||
    body.maxMembers < 2 ||
    body.maxMembers > MAX_ROOM_MEMBERS
  ) {
    throw new BadRequestException(`Send exactly one integer maxMembers field from 2 to ${MAX_ROOM_MEMBERS}.`);
  }
  return body.maxMembers;
}

@Controller('rooms')
export class RoomCapacityController {
  constructor(
    private readonly auth: AuthService,
    private readonly capacity: RoomCapacityService,
  ) {}

  @Patch(':id/capacity')
  @HttpCode(HttpStatus.OK)
  async setCapacity(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.capacity.setCapacity(roomId(id), user.id, requestedCapacity(body)) };
  }
}
