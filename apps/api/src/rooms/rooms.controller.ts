import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomInviteRedemptionService } from './room-invite-redemption.service.js';
import { asRoomObject, requiredRoomString, roomId } from './room-route-input.js';
import { RoomsService, type CreateRoomInput } from './rooms.service.js';
import { optionalRoomPassword } from './room-password-validation.js';
import { readCreateRoomRequest } from '../../../../packages/contracts/room-create.js';
import { isRoomInviteToken } from '../../../../packages/contracts/room-invite-token.js';

function createRoomInput(value: unknown): CreateRoomInput {
  const input = readCreateRoomRequest(value, process.env.NODE_ENV === 'development');
  if (!input) throw new BadRequestException('Enter a valid room name and optional external source.');
  return input;
}

function inviteJoinInput(value: unknown): { token: string; password?: string } {
  const body = asRoomObject(value);
  if (Object.keys(body).some((key) => key !== 'token' && key !== 'password')) {
    throw new BadRequestException('Only token and password are accepted.');
  }
  const token = requiredRoomString(body, 'token', 43);
  if (!isRoomInviteToken(token)) {
    throw new BadRequestException('Invite token is invalid.');
  }
  const password = optionalRoomPassword(body.password);
  return password === undefined ? { token } : { token, password };
}

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly auth: AuthService,
    private readonly rooms: RoomsService,
    private readonly invitations: RoomInviteRedemptionService,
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
    const input = inviteJoinInput(body);
    return { room: await this.invitations.joinWithInvite(user.id, input.token, input.password) };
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
