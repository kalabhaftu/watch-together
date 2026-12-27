import {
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
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';
import { NotificationsService } from './notifications.service.js';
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
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async list(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    const input = notificationListInput(query);
    return this.notifications.list(user.id, input.page, input.includeScreenings, input.includeCalls);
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
    const { includeScreenings, includeCalls } = notificationReadAllInput(query);
    rejectEmptyNotificationBody(body);
    return this.notifications.markAllRead(user.id, includeScreenings, includeCalls);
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

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
