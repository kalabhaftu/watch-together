import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  notificationFcmDevices,
  notificationPushOutbox,
  notificationPushSubscriptions,
  userNotificationPreferences,
  userNotifications,
} from '../database/schema.js';
import type { AccountDeletionTransaction } from './account-deletion.types.js';

@Injectable()
export class AccountDeletionNotificationDataService {
  async clear(tx: AccountDeletionTransaction, userId: string): Promise<void> {
    // Device deletion cascades to queued Android deliveries.
    await tx.delete(notificationFcmDevices).where(eq(notificationFcmDevices.userId, userId));
    await tx.delete(userNotificationPreferences).where(eq(userNotificationPreferences.userId, userId));
    await tx.delete(userNotifications).where(eq(userNotifications.userId, userId));
    await tx.delete(notificationPushOutbox).where(eq(notificationPushOutbox.userId, userId));
    await tx.delete(notificationPushSubscriptions).where(eq(notificationPushSubscriptions.userId, userId));
  }
}
