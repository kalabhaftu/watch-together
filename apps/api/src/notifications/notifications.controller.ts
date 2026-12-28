import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';
import { readNotificationEventPreference } from '../../../../packages/contracts/notification-event-preference.js';
import { NotificationEventPreferenceService } from './notification-event-preference.service.js';
import { NotificationsService } from './notifications.service.js';
import { notificationPageEtag } from './notification-etag.js';
import {
  notificationPreferencesPatch,
  notificationId,
  notificationListInput,
  notificationReadAllInput,
  rejectEmptyNotificationBody,
  rejectEmptyNotificationQuery,
} from './notifications.validation.js';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly auth: AuthService,
    private readonly notifications: NotificationsService,
    private readonly eventPreferences: NotificationEventPreferenceService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-cache, max-age=0')
  @Header('Vary', 'Cookie')
  async list(
    @Query() query: unknown,
    @Req() request: SessionRequest & { headers: { 'if-none-match'?: string | string[] } },
    @Res({ passthrough: true }) response: { header(name: string, value: string): unknown; status(code: number): unknown },
  ) {
    const user = await this.currentUser(request);
    const input = notificationListInput(query);
    const page = await this.notifications.list(user.id, input.page, input.includeScreenings, input.includeCalls, input.includeMedia, input.includeSecurity);
    const etag = notificationPageEtag(user.id, query, page);
    response.header('ETag', etag);
    const validators = request.headers['if-none-match'];
    if (typeof validators === 'string' && validators.split(',').some((value) => value.trim() === etag)) {
      response.status(304);
      return undefined;
    }
    return page;
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async markRead(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    rejectEmptyNotificationBody(body);
    return this.notifications.markRead(user.id, notificationId(rawId));
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async markAllRead(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const { includeScreenings, includeCalls, includeMedia, includeSecurity } = notificationReadAllInput(query);
    rejectEmptyNotificationBody(body);
    return this.notifications.markAllRead(user.id, includeScreenings, includeCalls, includeMedia, includeSecurity);
  }

  @Get('preferences')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async preferences(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    return this.notifications.preferences(user.id);
  }

  @Patch('preferences')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async updatePreferences(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    return this.notifications.updatePreferences(user.id, notificationPreferencesPatch(body));
  }

  @Get('media-processing-preference')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async mediaProcessingPreference(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    return this.eventPreferences.get(user.id, 'mediaProcessing');
  }

  @Patch('media-processing-preference')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async updateMediaProcessingPreference(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    const preference = readNotificationEventPreference(body);
    if (!preference) throw new BadRequestException('Provide an enabled boolean.');
    return this.eventPreferences.update(user.id, 'mediaProcessing', preference.enabled);
  }

  @Get('account-security-preference')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async accountSecurityPreference(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    return this.eventPreferences.get(user.id, 'accountSecurity');
  }

  @Patch('account-security-preference')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async updateAccountSecurityPreference(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyNotificationQuery(query);
    const preference = readNotificationEventPreference(body);
    if (!preference) throw new BadRequestException('Provide an enabled boolean.');
    return this.eventPreferences.update(user.id, 'accountSecurity', preference.enabled);
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
