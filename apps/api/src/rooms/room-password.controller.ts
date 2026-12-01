import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Param, Patch, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomPasswordService } from './room-password.service.js';
import { passwordForUpdate } from './room-password-validation.js';

@Controller('rooms')
export class RoomPasswordController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwords: RoomPasswordService,
  ) {}

  @Patch(':id/password')
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') rawId: string, @Body() value: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const body = asPasswordObject(value);
    if (Object.keys(body).length !== 1 || !Object.prototype.hasOwnProperty.call(body, 'password')) {
      throw new BadRequestException('Send only the password field. Use null to remove the password.');
    }
    return { room: await this.passwords.setPassword(roomId(rawId), user.id, passwordForUpdate(body.password)) };
  }
}

function asPasswordObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as Record<string, unknown>;
}
