import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { FriendRequestsService } from './friend-requests.service.js';
import { FriendshipsService } from './friendships.service.js';
import { PresenceService } from './presence.service.js';

type SocialRequest = {
  headers: {
    cookie?: string | string[];
    origin?: string | string[];
    'sec-fetch-site'?: string | string[];
  };
};

type JsonObject = Record<string, unknown>;

function sessionFromCookieHeader(cookieHeader: string | string[] | undefined, name: string): string | null {
  const header = typeof cookieHeader === 'string' ? cookieHeader : undefined;
  if (!header) return null;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim() || null;
  }
  return null;
}

function asObject(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as JsonObject;
}

function requestUsername(value: unknown): string {
  const body = asObject(value);
  if (Object.keys(body).some((key) => key !== 'username')) {
    throw new BadRequestException('Only a username can be provided.');
  }
  const username = body.username;
  if (typeof username !== 'string' || Buffer.byteLength(username, 'utf8') > 24 || !username.trim()) {
    throw new BadRequestException('username must be a valid account username.');
  }
  return username;
}

function heartbeatInput(value: unknown): { roomId: string | null; clientId: string | null; leave: boolean } {
  const body = asObject(value);
  if (Object.keys(body).some((key) => !['roomId', 'clientId', 'leave'].includes(key))) {
    throw new BadRequestException('Presence information is invalid.');
  }
  const roomId = body.roomId == null ? null : uuidParam(String(body.roomId), 'roomId');
  const clientId = body.clientId == null ? null : uuidParam(String(body.clientId), 'clientId');
  if ((body.roomId != null && typeof body.roomId !== 'string') ||
      (body.clientId != null && typeof body.clientId !== 'string') ||
      (body.leave !== undefined && typeof body.leave !== 'boolean') ||
      (clientId && !roomId) || (body.leave === true && (!roomId || !clientId))) {
    throw new BadRequestException('Presence information is invalid.');
  }
  return { roomId, clientId, leave: body.leave === true };
}

function uuidParam(value: string, field: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException(`${field} is invalid.`);
  }
  return value.toLowerCase();
}

function assertAllowedBrowserOrigin(request: SocialRequest): void {
  const originHeader = request.headers.origin;
  const fetchSiteHeader = request.headers['sec-fetch-site'];
  if (Array.isArray(originHeader) || Array.isArray(fetchSiteHeader)) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  const origin = originHeader;
  const fetchSite = fetchSiteHeader;
  if (origin === undefined) {
    if (fetchSite === 'cross-site') throw new ForbiddenException('Cross-site requests are not allowed.');
    return;
  }

  const allowedOrigins = new Set<string>();
  const configured = process.env.WEB_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000');
  if (configured) {
    try {
      const parsed = new URL(configured);
      const secureInProduction = process.env.NODE_ENV !== 'production' || parsed.protocol === 'https:';
      if (['http:', 'https:'].includes(parsed.protocol) && secureInProduction && !parsed.username && !parsed.password) {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Invalid configuration fails closed for browser requests.
    }
  }
  if (process.env.NODE_ENV === 'development') {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  if (
    !allowedOrigins.has(parsedOrigin.origin) ||
    origin !== parsedOrigin.origin ||
    !['http:', 'https:'].includes(parsedOrigin.protocol) ||
    fetchSite === 'cross-site'
  ) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
}

@Controller('friends')
export class FriendsController {
  constructor(
    private readonly auth: AuthService,
    private readonly friendships: FriendshipsService,
    private readonly friendRequests: FriendRequestsService,
  ) {}

  @Get()
  async list(@Req() request: SocialRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.friendships.listForUser(user.id);
  }

  @Post('requests')
  @HttpCode(HttpStatus.CREATED)
  async createRequest(@Body() body: unknown, @Req() request: SocialRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.friendRequests.sendRequest(user.id, requestUsername(body));
  }

  @Post('requests/:id/accept')
  @HttpCode(HttpStatus.OK)
  async acceptRequest(@Param('id') id: string, @Req() request: SocialRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.friendRequests.acceptRequest(user.id, uuidParam(id, 'Request identifier'));
  }

  @Delete('requests/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteRequest(@Param('id') id: string, @Req() request: SocialRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.friendRequests.deleteRequest(user.id, uuidParam(id, 'Request identifier'));
  }

  @Delete(':friendId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteFriend(@Param('friendId') friendId: string, @Req() request: SocialRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.friendships.deleteFriend(user.id, uuidParam(friendId, 'Friend identifier'));
  }
}

@Controller()
export class PresenceController {
  constructor(
    private readonly auth: AuthService,
    private readonly presence: PresenceService,
  ) {}

  @Post('presence/heartbeat')
  @HttpCode(HttpStatus.NO_CONTENT)
  async heartbeat(@Body() body: unknown, @Req() request: SocialRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = heartbeatInput(body);
    if (input.leave && input.roomId && input.clientId) {
      await this.presence.leaveRoom(user.id, input.roomId, input.clientId);
      return;
    }
    await this.presence.heartbeat(user.id, input.roomId, input.clientId);
  }

  @Get('rooms/:id/presence')
  async roomPresence(@Param('id') id: string, @Req() request: SocialRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.presence.roomMembers(uuidParam(id, 'Room identifier'), user.id);
  }
}
