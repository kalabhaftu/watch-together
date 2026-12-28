import { HttpException, HttpStatus, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../../auth/rate-limiter.js';
import { DatabaseService } from '../../database/database.service.js';
import { notificationFcmDevices, notificationFcmOutbox, users } from '../../database/schema.js';
import { FcmConfigService } from './fcm-config.service.js';
import { encryptFcmToken, hashFcmToken } from './fcm-token-crypto.js';

const MAX_DEVICES = 10;

@Injectable()
export class FcmDeviceService {
  constructor(
    private readonly database: DatabaseService,
    private readonly limiter: AuthRateLimiter,
    private readonly config: FcmConfigService,
  ) {}

  async save(userId: string, token: string): Promise<{ saved: true }> {
    const credentials = this.config.get();
    if (!credentials) throw new ServiceUnavailableException('Android push is not configured.');
    await this.limiter.consumeShared('fcm-device-save', userId, 20, 60 * 60_000);
    const tokenHash = hashFcmToken(token);
    const encryptedToken = encryptFcmToken(token, credentials.encryptionKey);
    await this.database.db.transaction(async (tx) => {
      const [account] = await tx.select({ id: users.id, deletedAt: users.deletedAt })
        .from(users).where(eq(users.id, userId)).for('update').limit(1);
      if (!account || account.deletedAt) throw new NotFoundException('Account not found.');
      const [existing] = await tx.select({ id: notificationFcmDevices.id, userId: notificationFcmDevices.userId })
        .from(notificationFcmDevices).where(eq(notificationFcmDevices.tokenHash, tokenHash)).for('update').limit(1);
      if (!existing || existing.userId !== userId) {
        const [count] = await tx.select({ count: sql<string>`count(*)::text` })
          .from(notificationFcmDevices).where(eq(notificationFcmDevices.userId, userId));
        if (Number(count?.count ?? 0) >= MAX_DEVICES) {
          throw new HttpException('This account has reached its Android notification limit.', HttpStatus.TOO_MANY_REQUESTS);
        }
      }
      if (existing && existing.userId !== userId) {
        await tx.delete(notificationFcmOutbox).where(eq(notificationFcmOutbox.deviceId, existing.id));
      }
      const now = new Date();
      await tx.insert(notificationFcmDevices).values({ userId, tokenHash, encryptedToken, updatedAt: now })
        .onConflictDoUpdate({ target: notificationFcmDevices.tokenHash, set: { userId, encryptedToken, updatedAt: now } });
    });
    return { saved: true };
  }

  async remove(userId: string, token: string): Promise<{ removed: true }> {
    await this.limiter.consumeShared('fcm-device-remove', userId, 30, 60 * 60_000);
    await this.database.db.transaction(async (tx) => {
      const [account] = await tx.select({ id: users.id, deletedAt: users.deletedAt })
        .from(users).where(eq(users.id, userId)).for('update').limit(1);
      if (!account || account.deletedAt) throw new NotFoundException('Account not found.');
      await tx.delete(notificationFcmDevices).where(and(
        eq(notificationFcmDevices.userId, userId), eq(notificationFcmDevices.tokenHash, hashFcmToken(token)),
      ));
    });
    return { removed: true };
  }
}
