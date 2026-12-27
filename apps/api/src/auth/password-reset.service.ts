import { createAccountSecurityNotification } from '../notifications/notification-writer.js';
import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { authChallenges, authEmailOutbox, sessions, users } from '../database/schema.js';
import {
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  ScryptCapacityError,
} from './crypto.js';
import { EmailDeliveryService, type EmailDelivery } from './email-delivery.service.js';
import { emailRateLimitKey, normalizeEmail, validatePassword } from './auth-validation.js';
import { encryptEmailToken } from './email-outbox-crypto.js';
import { withPublicEmailResponseTiming } from './email-response-timing.js';
import { AuthRateLimiter } from './rate-limiter.js';

const RESET_CHALLENGE_LIFETIME_MS = 30 * 60 * 1_000;
const GENERIC_RESET_MESSAGE = 'If an account matches that email, we will send a password reset link.';
const INVALID_RESET_MESSAGE = 'This password reset link is invalid or expired. Request a new link.';

type PasswordResetRequestResult = { message: string; resetUrl?: string };

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly emailDelivery: EmailDeliveryService,
  ) {}

  async requestPasswordReset(emailValue: string, clientAddress: string): Promise<PasswordResetRequestResult> {
    const startedAt = Date.now();
    await this.rateLimiter.consumeShared('password-reset-request-ip', clientAddress, 30, 60 * 60 * 1_000);
    const delivery = this.emailDelivery.getDelivery();
    const email = normalizeEmail(emailValue);
    const emailKey = emailRateLimitKey(email);
    await this.rateLimiter.consumeShared('password-reset-request-cooldown', emailKey, 1, 60 * 1_000);
    await this.rateLimiter.consumeShared('password-reset-request-email', emailKey, 5, 60 * 60 * 1_000);

    const [account] = await this.database.db
      .select({ id: users.id, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!account || account.deletedAt) {
      return withPublicEmailResponseTiming(startedAt, { message: GENERIC_RESET_MESSAGE });
    }

    const rawToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const encryptedToken = delivery.kind === 'resend' ? encryptEmailToken(rawToken) : null;
    const createdAt = new Date();
    const active = await this.database.db.transaction(async (tx) => {
      // Reset issuance and consumption both lock the account before its challenge rows.
      const [lockedUser] = await tx
        .select({ id: users.id, email: users.email, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, account.id))
        .for('update')
        .limit(1);
      if (!lockedUser || lockedUser.deletedAt) return false;

      await tx
        .update(authChallenges)
        .set({ consumedAt: createdAt })
        .where(
          and(
            eq(authChallenges.userId, lockedUser.id),
            eq(authChallenges.purpose, 'reset_password'),
            isNull(authChallenges.consumedAt),
          ),
        );
      await tx.insert(authChallenges).values({
        userId: lockedUser.id,
        purpose: 'reset_password',
        tokenHash,
        expiresAt: new Date(createdAt.getTime() + RESET_CHALLENGE_LIFETIME_MS),
      });
      if (encryptedToken) {
        await tx.insert(authEmailOutbox).values({
          userId: lockedUser.id,
          purpose: 'reset_password',
          ...encryptedToken,
        });
      }
      return true;
    });
    if (!active) return withPublicEmailResponseTiming(startedAt, { message: GENERIC_RESET_MESSAGE });

    const resetUrl = new URL('/reset-password', delivery.webUrl);
    resetUrl.hash = `token=${rawToken}`;
    if (delivery.kind === 'development-link') {
      return withPublicEmailResponseTiming(startedAt, { message: GENERIC_RESET_MESSAGE, resetUrl: resetUrl.toString() });
    }
    return withPublicEmailResponseTiming(startedAt, { message: GENERIC_RESET_MESSAGE });
  }

  async resetPassword(token: string, password: string, clientAddress: string): Promise<{ message: string }> {
    await this.rateLimiter.consumeShared('password-reset-consume-ip', clientAddress, 20, 15 * 60 * 1_000);
    validatePassword(password);

    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(token);
    } catch {
      throw new UnauthorizedException(INVALID_RESET_MESSAGE);
    }

    const now = new Date();
    const [target] = await this.database.db
      .select({ userId: authChallenges.userId })
      .from(authChallenges)
      .innerJoin(users, eq(users.id, authChallenges.userId))
      .where(
        and(
          eq(authChallenges.tokenHash, tokenHash),
          eq(authChallenges.purpose, 'reset_password'),
          isNull(authChallenges.consumedAt),
          gt(authChallenges.expiresAt, now),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    if (!target) throw new UnauthorizedException(INVALID_RESET_MESSAGE);

    let passwordHash: string;
    try {
      passwordHash = await hashPassword(password);
    } catch (error) {
      if (error instanceof ScryptCapacityError) {
        throw new ServiceUnavailableException('Authentication is busy. Try again shortly.');
      }
      throw error;
    }

    const completed = await this.database.db.transaction(async (tx) => {
      // Lock the user first so reset requests and verification follow one lock order.
      const [lockedUser] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, target.userId))
        .for('update')
        .limit(1);
      if (!lockedUser || lockedUser.deletedAt) return false;

      const [challenge] = await tx
        .select({ id: authChallenges.id })
        .from(authChallenges)
        .where(
          and(
            eq(authChallenges.tokenHash, tokenHash),
            eq(authChallenges.userId, lockedUser.id),
            eq(authChallenges.purpose, 'reset_password'),
            isNull(authChallenges.consumedAt),
            gt(authChallenges.expiresAt, new Date()),
          ),
        )
        .for('update')
        .limit(1);
      if (!challenge) return false;

      const consumedAt = new Date();
      await tx.update(users)
        .set({ passwordHash, updatedAt: consumedAt })
        .where(eq(users.id, lockedUser.id));
      await tx
        .update(authChallenges)
        .set({ consumedAt, pendingEmail: null })
        .where(
          and(
            eq(authChallenges.userId, lockedUser.id),
            inArray(authChallenges.purpose, ['reset_password', 'change_email']),
            isNull(authChallenges.consumedAt),
          ),
        );
      await tx
        .update(sessions)
        .set({ revokedAt: consumedAt })
        .where(and(eq(sessions.userId, lockedUser.id), isNull(sessions.revokedAt)));
      await createAccountSecurityNotification(tx, lockedUser.id, 'account_password_changed', consumedAt);
      return true;
    });

    if (!completed) throw new UnauthorizedException(INVALID_RESET_MESSAGE);
    return { message: 'Password updated. Sign in with your new password.' };
  }
}
