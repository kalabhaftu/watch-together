import { Injectable } from '@nestjs/common';
import { sendNotification } from 'web-push';
import { and, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import {
  notificationPushOutbox,
  notificationPushSubscriptions,
  users,
  userNotificationPreferences,
  userNotifications,
} from '../database/schema.js';
import { NotificationPushConfigService } from './notification-push-config.js';
import { isAllowedNotificationPushEndpoint } from './notification-push-validation.js';
import { visibleNotificationKinds } from './screening-notification-visibility.js';

const PUSH_TTL_SECONDS = 3_600;
const PUSH_TOPIC = 'watch-activity';
const GENERIC_PUSH_PAYLOAD = JSON.stringify({ type: 'notification' });

export type NotificationPushDeliveryJob = Pick<
  typeof notificationPushOutbox.$inferSelect,
  'id' | 'userId' | 'kind' | 'attempts'
>;

export type NotificationPushDeliveryResult = {
  retry: boolean;
  lastStatusCode: number | null;
};

@Injectable()
export class NotificationPushSenderService {
  constructor(
    private readonly database: DatabaseService,
    private readonly config: NotificationPushConfigService,
  ) {}

  async deliver(job: NotificationPushDeliveryJob): Promise<NotificationPushDeliveryResult> {
    const now = new Date();
    const [activeAccount] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, job.userId), isNull(users.deletedAt)))
      .limit(1);
    if (!activeAccount) return { retry: false, lastStatusCode: null };

    await this.database.db
      .delete(notificationPushSubscriptions)
      .where(and(
        eq(notificationPushSubscriptions.userId, job.userId),
        lte(notificationPushSubscriptions.expirationTime, now),
      ));
    const [preferences] = await this.database.db
      .select()
      .from(userNotificationPreferences)
      .where(eq(userNotificationPreferences.userId, job.userId))
      .limit(1);
    const [unread] = await this.database.db
      .select({ id: userNotifications.id })
      .from(userNotifications)
      .where(and(
        eq(userNotifications.userId, job.userId),
        eq(userNotifications.kind, job.kind),
        isNull(userNotifications.readAt),
        visibleNotificationKinds(true),
      ))
      .limit(1);
    if (!unread || !preferenceEnabled(job.kind, preferences)) {
      return { retry: false, lastStatusCode: null };
    }

    const subscriptions = await this.database.db
      .select({
        id: notificationPushSubscriptions.id,
        endpoint: notificationPushSubscriptions.endpoint,
        p256dh: notificationPushSubscriptions.p256dh,
        authSecret: notificationPushSubscriptions.authSecret,
        expirationTime: notificationPushSubscriptions.expirationTime,
      })
      .from(notificationPushSubscriptions)
      .innerJoin(users, eq(users.id, notificationPushSubscriptions.userId))
      .where(and(
        eq(notificationPushSubscriptions.userId, job.userId),
        isNull(users.deletedAt),
        or(isNull(notificationPushSubscriptions.expirationTime), gt(notificationPushSubscriptions.expirationTime, now)),
      ));
    if (subscriptions.length === 0) return { retry: false, lastStatusCode: null };

    let retry = false;
    let lastStatusCode: number | null = null;
    for (const subscription of subscriptions) {
      if (!isAllowedNotificationPushEndpoint(subscription.endpoint)) {
        await this.database.db.delete(notificationPushSubscriptions).where(eq(notificationPushSubscriptions.id, subscription.id));
        continue;
      }
      try {
        // Deleted accounts and subscriptions are rechecked before delivery; a push already in flight cannot be recalled.
        const result = await sendNotification(
          {
            endpoint: subscription.endpoint,
            expirationTime: subscription.expirationTime?.getTime() ?? null,
            keys: { p256dh: subscription.p256dh, auth: subscription.authSecret },
          },
          GENERIC_PUSH_PAYLOAD,
          {
            vapidDetails: this.config.getVapidDetails() ?? undefined,
            TTL: PUSH_TTL_SECONDS,
            urgency: 'low',
            topic: PUSH_TOPIC,
            timeout: 10_000,
          },
        );
        lastStatusCode = boundedStatusCode(result.statusCode);
      } catch (error) {
        const statusCode = safeStatusCode(error);
        lastStatusCode = statusCode;
        if (isPermanentSubscriptionFailure(statusCode)) {
          await this.database.db
            .delete(notificationPushSubscriptions)
            .where(eq(notificationPushSubscriptions.id, subscription.id));
        } else {
          retry = true;
        }
      }
    }

    return { retry, lastStatusCode };
  }
}

function preferenceEnabled(
  kind: (typeof userNotifications.$inferSelect)['kind'],
  preferences: typeof userNotificationPreferences.$inferSelect | undefined,
): boolean {
  if (!preferences) return true;
  if (kind === 'friend_request') return preferences.friendRequestsEnabled;
  if (kind === 'direct_message') return preferences.directMessagesEnabled;
  if (kind === 'room_mention') return preferences.roomMentionsEnabled;
  if (kind === 'screening_reminder') return true;
  return preferences.roomInvitationsEnabled;
}

function safeStatusCode(value: unknown): number | null {
  if (typeof value !== 'object' || value === null || !('statusCode' in value)) return null;
  return boundedStatusCode(value.statusCode);
}

function isPermanentSubscriptionFailure(statusCode: number | null): boolean {
  // Only an expired or missing endpoint proves the subscription is unusable.
  // Authentication and request errors can affect every subscription when VAPID
  // configuration is wrong, so retain subscriptions for later delivery attempts.
  return statusCode === 404 || statusCode === 410;
}

function boundedStatusCode(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599
    ? value
    : null;
}
