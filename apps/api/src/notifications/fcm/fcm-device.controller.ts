import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Post, Query, Req } from '@nestjs/common';
import { AuthService } from '../../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../../auth/session-http.js';
import { FcmConfigService } from './fcm-config.service.js';
import { FcmDeviceService } from './fcm-device.service.js';

function tokenFromBody(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body) || Object.keys(body).length !== 1 ||
      !('token' in body) || typeof body.token !== 'string' || !/^[A-Za-z0-9_:.-]{32,4096}$/.test(body.token)) {
    throw new BadRequestException('Provide a valid Android registration token.');
  }
  return body.token;
}

function rejectQuery(query: unknown): void {
  if (typeof query !== 'object' || query === null || Array.isArray(query) || Object.keys(query).length) {
    throw new BadRequestException('This route does not accept query parameters.');
  }
}

@Controller('notifications/fcm')
export class FcmDeviceController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: FcmConfigService,
    private readonly devices: FcmDeviceService,
  ) {}

  @Get('status')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async status(@Query() query: unknown, @Req() request: SessionRequest) {
    await this.currentUser(request);
    rejectQuery(query);
    return { enabled: this.config.enabled() };
  }

  @Post('devices')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async save(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectQuery(query);
    return this.devices.save(user.id, tokenFromBody(body));
  }

  @Delete('devices')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async remove(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectQuery(query);
    return this.devices.remove(user.id, tokenFromBody(body));
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }
}
