import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { authChallenges, authEmailOutbox, profiles, sessions, users } from '../database/schema.js';
import {
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  ScryptCapacityError,
} from './crypto.js';
import { isUniqueViolation } from './database-errors.js';
import { EmailDeliveryService, type EmailDelivery } from './email-delivery.service.js';
import { normalizeDisplayName, normalizeUsername } from './profile-validation.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { emailRateLimitKey, normalizeEmail, validatePassword } from './auth-validation.js';
import { encryptEmailToken } from './email-outbox-crypto.js';
import { withPublicEmailResponseTiming } from './email-response-timing.js';
import { getPublicUserWith } from './auth-user-query.js';
import type { AuthResult, RegistrationInput } from './auth.types.js';
import { AUTH_SESSION_LIFETIME_MS } from './auth.constants.js';

const EMAIL_CHALLENGE_LIFETIME_MS = 30 * 60 * 1_000;
const GENERIC_REGISTRATION_MESSAGE =
  'If the request can be completed, we will send an email with next steps.';

@Injectable()
export class AccountRegistrationService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly emailDelivery: EmailDeliveryService,
  ) {}

  async register(input: RegistrationInput, clientAddress: string): Promise<{ message: string; verificationUrl?: string }> {
    const startedAt = Date.now();
    await this.rateLimiter.consumeShared('register-ip', clientAddress, 100, 60 * 60 * 1_000);
    const delivery = this.emailDelivery.getDelivery();
    const email = normalizeEmail(input.email);
    await this.rateLimiter.consumeShared('register-email', emailRateLimitKey(email), 5, 60 * 60 * 1_000);
    const username = normalizeUsername(input.username);
    const displayName = normalizeDisplayName(input.displayName);
    validatePassword(input.password);

    let passwordHash: string;
    try {
      passwordHash = await hashPassword(input.password);
    } catch (error) {
      if (error instanceof ScryptCapacityError) throw new ServiceUnavailableException('Authentication is busy. Try again shortly.');
      throw error;
    }

    const [existing] = await this.database.db
      .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      if (existing.deletedAt) {
        return withPublicEmailResponseTiming(startedAt, { message: GENERIC_REGISTRATION_MESSAGE });
      }
      if (!existing.emailVerifiedAt) {
        const verification = await this.issueVerification(existing.id, delivery);
        return withPublicEmailResponseTiming(startedAt, verification?.verificationUrl
          ? { message: GENERIC_REGISTRATION_MESSAGE, verificationUrl: verification.verificationUrl }
          : { message: GENERIC_REGISTRATION_MESSAGE });
      }
      return withPublicEmailResponseTiming(startedAt, { message: GENERIC_REGISTRATION_MESSAGE });
    }

    let createdUserId: string;
    try {
      createdUserId = await this.database.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(users)
          .values({ email, passwordHash })
          .returning({ id: users.id });
        if (!created) throw new Error('Account creation did not return an identifier');

        await tx.insert(profiles).values({ userId: created.id, username, displayName });
        return created.id;
      });
    } catch (error) {
      // Concurrent signup for the same email has the same generic response as an existing account.
      if (isUniqueViolation(error, 'users_email_lower_unique')) {
        return withPublicEmailResponseTiming(startedAt, { message: GENERIC_REGISTRATION_MESSAGE });
      }
      if (isUniqueViolation(error, 'profiles_username_lower_unique')) {
        throw new ConflictException({ code: 'USERNAME_UNAVAILABLE', message: 'That username is unavailable. Choose another username.' });
      }
      throw error;
    }

    // Create a fresh challenge so only the value sent after the committed account transaction is usable.
    const verification = await this.issueVerification(createdUserId, delivery);
    return withPublicEmailResponseTiming(startedAt, verification?.verificationUrl
      ? { message: GENERIC_REGISTRATION_MESSAGE, verificationUrl: verification.verificationUrl }
      : { message: GENERIC_REGISTRATION_MESSAGE });
  }

  async resendVerification(emailValue: string, clientAddress: string): Promise<{ message: string; verificationUrl?: string }> {
    const startedAt = Date.now();
    await this.rateLimiter.consumeShared('resend-ip', clientAddress, 100, 60 * 60 * 1_000);
    const delivery = this.emailDelivery.getDelivery();
    const email = normalizeEmail(emailValue);
    const emailKey = emailRateLimitKey(email);
    await this.rateLimiter.consumeShared('resend-cooldown', emailKey, 1, 60 * 1_000);
    await this.rateLimiter.consumeShared('resend-email', emailKey, 5, 60 * 60 * 1_000);
    const [existing] = await this.database.db
      .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!existing || existing.deletedAt || existing.emailVerifiedAt) {
      return withPublicEmailResponseTiming(startedAt, { message: GENERIC_REGISTRATION_MESSAGE });
    }

    const verification = await this.issueVerification(existing.id, delivery);
    return withPublicEmailResponseTiming(startedAt, verification?.verificationUrl
      ? { message: GENERIC_REGISTRATION_MESSAGE, verificationUrl: verification.verificationUrl }
      : { message: GENERIC_REGISTRATION_MESSAGE });
  }

  async verifyEmail(token: string, clientAddress: string): Promise<AuthResult> {
    await this.rateLimiter.consumeShared('verify-ip', clientAddress, 24, 15 * 60 * 1_000);
    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(token);
    } catch {
      throw new UnauthorizedException('This verification link is invalid or expired. Request a new link.');
    }

    const now = new Date();
    const [target] = await this.database.db
      .select({ userId: authChallenges.userId })
      .from(authChallenges)
      .where(
        and(
          eq(authChallenges.tokenHash, tokenHash),
          eq(authChallenges.purpose, 'verify_email'),
          isNull(authChallenges.consumedAt),
          gt(authChallenges.expiresAt, now),
        ),
      )
      .limit(1);
    if (!target) throw new UnauthorizedException('This verification link is invalid or expired. Request a new link.');

    const sessionToken = createOpaqueToken();
    const sessionHash = hashOpaqueToken(sessionToken);
    const expiresAt = new Date(Date.now() + AUTH_SESSION_LIFETIME_MS);

    const result = await this.database.db.transaction(async (tx) => {
      // All challenge mutations lock the owner first, avoiding a resend/verify lock-order deadlock.
      const [lockedUser] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, target.userId))
        .for('update')
        .limit(1);

      if (!lockedUser || lockedUser.deletedAt) return null;

      const verifiedAt = new Date();
      const [challenge] = await tx
        .select({ id: authChallenges.id })
        .from(authChallenges)
        .where(
          and(
            eq(authChallenges.tokenHash, tokenHash),
            eq(authChallenges.userId, target.userId),
            eq(authChallenges.purpose, 'verify_email'),
            isNull(authChallenges.consumedAt),
            gt(authChallenges.expiresAt, verifiedAt),
          ),
        )
        .for('update')
        .limit(1);

      if (!challenge) return null;
      await tx
        .update(users)
        .set({ emailVerifiedAt: verifiedAt, updatedAt: verifiedAt })
        .where(eq(users.id, target.userId));
      await tx
        .update(authChallenges)
        .set({ consumedAt: verifiedAt })
        .where(
          and(
            eq(authChallenges.userId, target.userId),
            eq(authChallenges.purpose, 'verify_email'),
            isNull(authChallenges.consumedAt),
          ),
        );
      await tx.insert(sessions).values({
        userId: target.userId,
        tokenHash: sessionHash,
        expiresAt,
      });

      return getPublicUserWith(tx, target.userId);
    });

    if (!result) throw new UnauthorizedException('This verification link is invalid or expired. Request a new link.');
    return { user: result, sessionToken };
  }

  async issueVerification(
    userId: string,
    delivery: EmailDelivery,
  ): Promise<{ verificationUrl?: string } | null> {
    const rawToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const encryptedToken = delivery.kind === 'resend' ? encryptEmailToken(rawToken) : null;
    const now = new Date();

    const active = await this.database.db.transaction(async (tx) => {
      const [lockedUser] = await tx
        .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!lockedUser || lockedUser.deletedAt || lockedUser.emailVerifiedAt) return false;

      await tx
        .update(authChallenges)
        .set({ consumedAt: now })
        .where(
          and(
            eq(authChallenges.userId, userId),
            eq(authChallenges.purpose, 'verify_email'),
            isNull(authChallenges.consumedAt),
          ),
        );
      await tx.insert(authChallenges).values({
        userId,
        purpose: 'verify_email',
        tokenHash,
        expiresAt: new Date(Date.now() + EMAIL_CHALLENGE_LIFETIME_MS),
      });
      if (encryptedToken) {
        await tx.insert(authEmailOutbox).values({
          userId,
          purpose: 'verify_email',
          ...encryptedToken,
        });
      }
      return true;
    });

    if (!active) return null;

    const verificationUrl = new URL('/verify', delivery.webUrl);
    verificationUrl.hash = `token=${rawToken}`;
    if (delivery.kind === 'development-link') return { verificationUrl: verificationUrl.toString() };

    // The challenge and encrypted email payload commit together; delivery runs outside this request.
    return null;
  }
}
