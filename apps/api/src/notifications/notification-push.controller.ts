import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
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
import { NotificationPushConfigService } from './notification-push-config.js';
import { notificationPushEndpoint, notificationPushSubscription, rejectEmptyPushQuery } from './notification-push-validation.js';
import { NotificationPushSubscriptionsService } from './notification-push-subscriptions.service.js';

@Controller('notifications/push')
export class NotificationPushController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: NotificationPushConfigService,
    private readonly subscriptions: NotificationPushSubscriptionsService,
  ) {}

  @Get('config')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async configForCurrentUser(@Query() query: unknown, @Req() request: SessionRequest) {
    await this.currentUser(request);
    rejectEmptyPushQuery(query);
    return this.config.publicConfiguration();
  }

  @Post('subscriptions')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async saveSubscription(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyPushQuery(query);
    return this.subscriptions.save(user.id, notificationPushSubscription(body));
  }

  @Post('subscriptions/status')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async subscriptionStatus(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyPushQuery(query);
    return this.subscriptions.isRegistered(user.id, notificationPushEndpoint(body));
  }

  @Delete('subscriptions')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async removeSubscription(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    rejectEmptyPushQuery(query);
    return this.subscriptions.remove(user.id, notificationPushEndpoint(body));
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
