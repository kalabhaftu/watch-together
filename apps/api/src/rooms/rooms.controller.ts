import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { RoomsService, type CreateInviteInput, type CreateRoomInput } from './rooms.service.js';

type RoomRequest = {
  ip: string;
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

function requiredString(body: JsonObject, field: string, maximumBytes: number): string {
  const value = body[field];
  if (typeof value !== 'string' || value.length === 0 || Buffer.byteLength(value, 'utf8') > maximumBytes) {
    throw new BadRequestException(`${field} is required and must not exceed ${maximumBytes} UTF-8 bytes.`);
  }
  return value;
}

function roomId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Room identifier is invalid.');
  }
  return value.toLowerCase();
}

function createRoomInput(value: unknown): CreateRoomInput {
  const body = asObject(value);
  const name = requiredString(body, 'name', 320).trim();
  if (!name || Array.from(name).length > 80) {
    throw new BadRequestException('Room name must be 1–80 characters.');
  }
  return { name };
}

function optionalInteger(
  body: JsonObject,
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
  const body = asObject(value);
  return {
    expiresInMinutes: optionalInteger(body, 'expiresInMinutes', 24 * 60, 1, 7 * 24 * 60),
    maxUses: optionalInteger(body, 'maxUses', 5, 1, 50),
  };
}

function inviteToken(value: unknown): string {
  const body = asObject(value);
  const token = requiredString(body, 'token', 43);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new BadRequestException('Invite token is invalid.');
  }
  return token;
}

function assertAllowedBrowserOrigin(request: RoomRequest): void {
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
      if (
        ['http:', 'https:'].includes(parsed.protocol) &&
        secureInProduction &&
        !parsed.username &&
        !parsed.password
      ) {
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
    fetchSite === 'cross-site'
  ) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
}

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly auth: AuthService,
    private readonly rooms: RoomsService,
  ) {}

  @Get()
  async list(@Req() request: RoomRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { rooms: await this.rooms.listForUser(user.id) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown, @Req() request: RoomRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.rooms.create(user.id, createRoomInput(body)) };
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  async join(@Body() body: unknown, @Req() request: RoomRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.rooms.joinWithInvite(user.id, inviteToken(body)) };
  }

  @Get(':id')
  async get(@Param('id') id: string, @Req() request: RoomRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.rooms.getForUser(roomId(id), user.id) };
  }

  @Post(':id/invites')
  @HttpCode(HttpStatus.CREATED)
  async createInvite(@Param('id') id: string, @Body() body: unknown, @Req() request: RoomRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.rooms.createInvite(roomId(id), user.id, createInviteInput(body));
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  async leave(@Param('id') id: string, @Req() request: RoomRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.rooms.leave(roomId(id), user.id);
  }
}
