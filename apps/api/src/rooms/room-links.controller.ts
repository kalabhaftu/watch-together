import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomInviteCreationService, type CreateInviteInput } from './room-invite-creation.service.js';
import { asRoomObject, roomId, type RoomJsonObject } from './room-route-input.js';

function optionalInteger(
  body: RoomJsonObject,
  field: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const value = body[field];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new BadRequestException(`${field} must be an integer from ${minimum} to ${maximum}.`);
  }
  return value;
}

function createInviteInput(value: unknown): CreateInviteInput {
  const body = asRoomObject(value);
  if (body.allowGuests !== undefined && typeof body.allowGuests !== 'boolean') {
    throw new BadRequestException('Choose whether this link allows guests.');
  }
  return {
    expiresInMinutes: optionalInteger(body, 'expiresInMinutes', 24 * 60, 1, 7 * 24 * 60),
    allowGuests: body.allowGuests === true,
    maxUses: optionalInteger(body, 'maxUses', 5, 1, 50),
  };
}

@Controller('rooms')
export class RoomLinksController {
  constructor(
    private readonly auth: AuthService,
    private readonly invitations: RoomInviteCreationService,
  ) {}

  @Post(':id/invites')
  @HttpCode(HttpStatus.CREATED)
  async createInvite(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.invitations.createInvite(roomId(id), user.id, createInviteInput(body));
  }
}
