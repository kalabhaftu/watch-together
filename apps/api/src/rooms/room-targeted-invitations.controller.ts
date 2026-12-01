import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';
import { RoomTargetedInvitationsService } from './room-targeted-invitations.service.js';
import { RoomTargetedInvitationResponseService } from './room-targeted-invitation-response.service.js';
import { optionalRoomPassword } from './room-password-validation.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type JsonObject = Record<string, unknown>;

@Controller('room-invitations')
export class RoomTargetedInvitationsController {
  constructor(
    private readonly auth: AuthService,
    private readonly invitations: RoomTargetedInvitationsService,
    private readonly responses: RoomTargetedInvitationResponseService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async list(@Query() query: unknown, @Req() request: SessionRequest) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    return this.invitations.listIncoming(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async create(@Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = createInput(body);
    return this.invitations.create(user.id, input);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async accept(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectQuery(query);
    return this.responses.accept(user.id, invitationId(rawId), acceptedPassword(body));
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async decline(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyRequestParts(body, query);
    return this.responses.decline(user.id, invitationId(rawId));
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}

function createInput(value: unknown): { roomId: string; recipientId: string } {
  const body = asObject(value, 'A room invitation object is required.');
  if (Object.keys(body).some((key) => key !== 'roomId' && key !== 'recipientId')) {
    throw new BadRequestException('Only roomId and recipientId are accepted.');
  }
  return {
    roomId: requiredUuid(body, 'roomId'),
    recipientId: requiredUuid(body, 'recipientId'),
  };
}

function requiredUuid(body: JsonObject, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new BadRequestException(`${field} must be a valid identifier.`);
  }
  return value.toLowerCase();
}

function invitationId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Invitation identifier is invalid.');
  return value.toLowerCase();
}

function rejectQuery(value: unknown): void {
  const query = value === undefined ? {} : asObject(value, 'This route does not accept query parameters.');
  if (Object.keys(query).length > 0) {
    throw new BadRequestException('This route does not accept query parameters.');
  }
}

function rejectEmptyRequestParts(body: unknown, query: unknown): void {
  if (body !== undefined && Object.keys(asObject(body, 'This route does not accept a request body.')).length > 0) {
    throw new BadRequestException('This route does not accept a request body.');
  }
  rejectQuery(query);
}

function acceptedPassword(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const body = asObject(value, 'A JSON object is required.');
  if (Object.keys(body).some((key) => key !== 'password')) {
    throw new BadRequestException('Only password is accepted.');
  }
  return optionalRoomPassword(body.password);
}

function asObject(value: unknown, message: string): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException(message);
  }
  return value as JsonObject;
}
