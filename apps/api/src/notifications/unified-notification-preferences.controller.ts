import { BadRequestException, Body, Controller, Get, Header, Patch, Query, Req } from '@nestjs/common';
import { readUnifiedNotificationPreferencesPatch } from '../../../../packages/contracts/notification-unified-preferences.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { rejectEmptyNotificationQuery } from './notifications.validation.js';
import { UnifiedNotificationPreferencesService } from './unified-notification-preferences.service.js';

@Controller('notifications/unified-preferences')
export class UnifiedNotificationPreferencesController {
  constructor(private readonly auth: AuthService, private readonly preferences: UnifiedNotificationPreferencesService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async read(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    return this.preferences.read(user.id);
  }

  @Patch()
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async update(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    const changes = readUnifiedNotificationPreferencesPatch(body);
    if (!changes) throw new BadRequestException('Provide one or more valid notification preferences.');
    return this.preferences.update(user.id, changes);
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }
}
