import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { AccountSettingsService } from './account-settings.service.js';
import { profileInput, settingsInput } from './account-settings.validation.js';
import { AuthService } from './auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from './session-http.js';

@Controller('auth')
export class AccountController {
  constructor(
    private readonly auth: AuthService,
    private readonly accountSettings: AccountSettingsService,
  ) {}

  @Get('me')
  async currentUser(@Req() request: SessionRequest) {
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return { user: await this.auth.currentUser(sessionToken) };
  }

  @Patch('profile')
  async updateProfile(@Body() value: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return {
      user: await this.accountSettings.updateProfile(
        sessionToken,
        profileInput(value),
      ),
    };
  }

  @Get('settings')
  async settings(@Req() request: SessionRequest) {
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return { settings: await this.accountSettings.settings(sessionToken) };
  }

  @Patch('settings')
  async updateSettings(@Body() value: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return {
      settings: await this.accountSettings.updateSettings(sessionToken, settingsInput(value)),
    };
  }
}
