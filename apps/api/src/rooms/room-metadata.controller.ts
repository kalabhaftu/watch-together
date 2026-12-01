import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Param, Patch, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomMetadataService, type UpdateRoomMetadataInput } from './room-metadata.service.js';

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as JsonObject;
}

function roomId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Room identifier is invalid.');
  }
  return value.toLowerCase();
}

function updateInput(value: unknown): UpdateRoomMetadataInput {
  const body = asObject(value);
  if (typeof body.name !== 'string' || typeof body.description !== 'string') {
    throw new BadRequestException('Room name and description are required.');
  }

  const name = body.name.trim();
  const description = body.description.trim();
  if (!name || /[\u0000-\u001f\u007f-\u009f]/u.test(name) || Array.from(name).length > 80) {
    throw new BadRequestException('Room name must contain 1–80 characters.');
  }
  if (description.includes('\u0000') || Array.from(description).length > 500) {
    throw new BadRequestException('Room description must not exceed 500 characters.');
  }
  return { name, description };
}

@Controller('rooms')
export class RoomMetadataController {
  constructor(
    private readonly auth: AuthService,
    private readonly metadata: RoomMetadataService,
  ) {}

  @Patch(':id/metadata')
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return { room: await this.metadata.update(roomId(id), user.id, updateInput(body)) };
  }
}
