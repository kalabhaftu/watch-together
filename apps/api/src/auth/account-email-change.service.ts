import { createAccountSecurityNotification } from '../notifications/notification-writer.js';
import {
  ForbiddenException, Injectable, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { authChallenges, authEmailOutbox, sessions, users } from '../database/schema.js';
import { AuthService } from './auth.service.js';
import { emailRateLimitKey, normalizeEmail } from './auth-validation.js';
import { createOpaqueToken, hashOpaqueToken, ScryptCapacityError, verifyPassword } from './crypto.js';
import { isUniqueViolation } from './database-errors.js';
import { EmailDeliveryService } from './email-delivery.service.js';
import { encryptEmailToken } from './email-outbox-crypto.js';
import { withPublicEmailResponseTiming } from './email-response-timing.js';
import { AuthRateLimiter } from './rate-limiter.js';

const CHANGE_LIFETIME_MS = 30 * 60 * 1_000;
const REQUEST_MESSAGE = 'If the request can be completed, a confirmation link will be sent to the new address.';
const INVALID_LINK = 'This email change link is invalid or cannot be used. Request a new link.';

@Injectable()
export class AccountEmailChangeService {
  constructor(
    private readonly auth: AuthService,
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly emailDelivery: EmailDeliveryService,
  ) {}

  async requestChange(sessionToken: string | null, emailValue: string, password: string, clientAddress: string) {
    await this.rateLimiter.consumeShared('email-change-request-ip', clientAddress, 30, 60 * 60 * 1_000);
    const viewer = await this.auth.currentUser(sessionToken);
    if (viewer.isGuest || !viewer.emailVerifiedAt || !sessionToken) {
      throw new ForbiddenException('A verified account is required to change email.');
    }
    await this.rateLimiter.consumeShared('email-change-request-account', viewer.id, 5, 60 * 60 * 1_000);
    const email = normalizeEmail(emailValue);
    await this.rateLimiter.consumeShared('email-change-request-address', emailRateLimitKey(email), 10, 60 * 60 * 1_000);

    const [account] = await this.database.db.select({
      passwordHash: users.passwordHash, emailVerifiedAt: users.emailVerifiedAt,
      isGuest: users.isGuest, deletedAt: users.deletedAt,
    }).from(users).where(eq(users.id, viewer.id)).limit(1);
    if (!account?.passwordHash || account.isGuest || !account.emailVerifiedAt || account.deletedAt) {
      throw new ForbiddenException('A verified account is required to change email.');
    }
    const matches = await verifyPassword(password, account.passwordHash).catch((error: unknown) => {
      if (error instanceof ScryptCapacityError) throw new ServiceUnavailableException('Authentication is busy. Try again shortly.');
      throw error;
    });
    if (!matches) throw new UnauthorizedException('Current password is incorrect.');

    const delivery = this.emailDelivery.getDelivery();
    // Ownership must be proved through delivery to the new address in every environment.
    if (delivery.kind !== 'resend') throw new ServiceUnavailableException('Account email delivery is not configured.');
    const token = createOpaqueToken();
    const tokenHash = hashOpaqueToken(token);
    const encryptedToken = encryptEmailToken(token);
    const sessionHash = hashOpaqueToken(sessionToken);
    const startedAt = Date.now();
    await this.database.db.transaction(async (tx) => {
      // All credential changes lock the user before challenge and session rows.
      const [locked] = await tx.select({
        email: users.email, passwordHash: users.passwordHash, emailVerifiedAt: users.emailVerifiedAt,
        isGuest: users.isGuest, deletedAt: users.deletedAt,
      }).from(users).where(eq(users.id, viewer.id)).for('update').limit(1);
      if (!locked || locked.deletedAt || locked.isGuest || !locked.emailVerifiedAt ||
        locked.passwordHash !== account.passwordHash) throw new UnauthorizedException('Authentication required.');
      const [session] = await tx.select({ id: sessions.id }).from(sessions)
        .where(and(eq(sessions.userId, viewer.id), eq(sessions.tokenHash, sessionHash),
          isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()))).for('share').limit(1);
      if (!session) throw new UnauthorizedException('Authentication required.');
      const now = new Date();
      await tx.update(authChallenges).set({ consumedAt: now, pendingEmail: null })
        .where(and(eq(authChallenges.userId, viewer.id), eq(authChallenges.purpose, 'change_email'),
          isNull(authChallenges.consumedAt)));
      if (locked.email === email) return;
      await tx.insert(authChallenges).values({
        userId: viewer.id, purpose: 'change_email', tokenHash, pendingEmail: email,
        expiresAt: new Date(now.getTime() + CHANGE_LIFETIME_MS),
      });
      await tx.insert(authEmailOutbox).values({ userId: viewer.id, purpose: 'change_email', ...encryptedToken });
    });
    return withPublicEmailResponseTiming(startedAt, { message: REQUEST_MESSAGE });
  }

  async confirmChange(token: string, clientAddress: string) {
    await this.rateLimiter.consumeShared('email-change-confirm-ip', clientAddress, 20, 15 * 60 * 1_000);
    let tokenHash: string;
    try { tokenHash = hashOpaqueToken(token); } catch { throw new UnauthorizedException(INVALID_LINK); }
    const [target] = await this.database.db.select({ userId: authChallenges.userId }).from(authChallenges)
      .where(and(eq(authChallenges.tokenHash, tokenHash), eq(authChallenges.purpose, 'change_email'),
        isNull(authChallenges.consumedAt), gt(authChallenges.expiresAt, new Date()))).limit(1);
    if (!target) throw new UnauthorizedException(INVALID_LINK);

    let completed: boolean;
    try {
      completed = await this.database.db.transaction(async (tx) => {
        const [account] = await tx.select({
          id: users.id, isGuest: users.isGuest, emailVerifiedAt: users.emailVerifiedAt, deletedAt: users.deletedAt,
        }).from(users).where(eq(users.id, target.userId)).for('update').limit(1);
        if (!account || account.deletedAt || account.isGuest || !account.emailVerifiedAt) return false;
        const [challenge] = await tx.select({ id: authChallenges.id, pendingEmail: authChallenges.pendingEmail })
          .from(authChallenges).where(and(
            eq(authChallenges.userId, account.id), eq(authChallenges.tokenHash, tokenHash),
            eq(authChallenges.purpose, 'change_email'), isNull(authChallenges.consumedAt),
            gt(authChallenges.expiresAt, new Date()),
          )).for('update').limit(1);
        if (!challenge?.pendingEmail) return false;
        const now = new Date();
        await tx.update(users).set({ email: challenge.pendingEmail, emailVerifiedAt: now, updatedAt: now })
          .where(eq(users.id, account.id));
        // Old reset links and pending email changes must no longer authorize credential changes.
        await tx.update(authChallenges).set({ consumedAt: now, pendingEmail: null })
          .where(and(eq(authChallenges.userId, account.id), isNull(authChallenges.consumedAt)));
        await tx.update(sessions).set({ revokedAt: now })
          .where(and(eq(sessions.userId, account.id), isNull(sessions.revokedAt)));
        await createAccountSecurityNotification(tx, account.id, 'account_email_changed', now);
        return true;
      });
    } catch (error) {
      if (!isUniqueViolation(error, 'users_email_lower_unique')) throw error;
      // A concurrent registration or email change won the unique index. Consume this
      // token without disclosing which account, if any, owns the address.
      await this.database.db.transaction(async (tx) => {
        await tx.select({ id: users.id }).from(users).where(eq(users.id, target.userId)).for('update').limit(1);
        await tx.update(authChallenges).set({ consumedAt: new Date(), pendingEmail: null })
          .where(and(eq(authChallenges.userId, target.userId), eq(authChallenges.tokenHash, tokenHash),
            eq(authChallenges.purpose, 'change_email'), isNull(authChallenges.consumedAt)));
      });
      completed = false;
    }
    if (!completed) throw new UnauthorizedException(INVALID_LINK);
    return { message: 'Email updated. Sign in with your new email.' };
  }
}
