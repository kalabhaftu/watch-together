import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomInvitationsService } from './room-invitations.service.js';
import { asRoomObject, requiredRoomString, roomId } from './room-route-input.js';
import { RoomsService, type CreateRoomInput } from './rooms.service.js';

function createRoomInput(value: unknown): CreateRoomInput {
  const body = asRoomObject(value);
  const name = requiredRoomString(body, 'name', 320).trim();
  if (!name || Array.from(name).length > 80 || /[\u0000-\u001f\u007f-\u009f]/u.test(name)) {
    throw new BadRequestException('Room name must be 1–80 characters.');
  }
  return { name };
}

function inviteToken(value: unknown): string {
  const body = asRoomObject(value);
  const token = requiredRoomString(body, 'token', 43);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new BadRequestException('Invite token is invalid.');
  }
  return token;
}

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly auth: AuthService,
    private readonly rooms: RoomsService,
    private readonly invitations: RoomInvitationsService,
  ) {}

  @Get()
  async list(@Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { rooms: await this.rooms.listForUser(user.id) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.rooms.create(user.id, createRoomInput(body)) };
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  async join(@Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.invitations.joinWithInvite(user.id, inviteToken(body)) };
  }

  @Get(':id')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.rooms.getForUser(roomId(id), user.id) };
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  async leave(@Param('id') id: string, @Req() request: SessionRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.rooms.leave(roomId(id), user.id);
  }
}
