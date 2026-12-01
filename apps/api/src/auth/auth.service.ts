import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { authChallenges, authEmailOutbox, profiles, sessions, users } from '../database/schema.js';
import {
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  ScryptCapacityError,
  verifyPassword,
} from './crypto.js';
import { isUniqueViolation } from './database-errors.js';
import { EmailDeliveryService, type EmailDelivery } from './email-delivery.service.js';
import { normalizeDisplayName, normalizeUsername } from './profile-validation.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { emailRateLimitKey, normalizeEmail, validatePassword } from './auth-validation.js';
import { encryptEmailToken } from './email-outbox-crypto.js';
import { withPublicEmailResponseTiming } from './email-response-timing.js';

const EMAIL_CHALLENGE_LIFETIME_MS = 30 * 60 * 1_000;
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1_000;
const DEV_SESSION_COOKIE = 'watch_session';
const PROD_SESSION_COOKIE = '__Host-watch_session';
const GENERIC_REGISTRATION_MESSAGE =
  'If the request can be completed, we will send an email with next steps.';
const INVALID_CREDENTIALS_MESSAGE = 'Email or password is incorrect.';

const DUMMY_PASSWORD_HASH = [
  'scrypt',
  '1',
  '131072',
  '8',
  '1',
  Buffer.alloc(16).toString('base64url'),
  Buffer.alloc(64).toString('base64url'),
].join('$');

export type RegistrationInput = {
  email: string;
  password: string;
  username: string;
  displayName: string;
};

export type LoginInput = { email: string; password: string };

export type UserProfile = {
  username: string;
  displayName: string;
  bio: string | null;
};

export type PublicUser = {
  id: string;
  email: string;
  emailVerifiedAt: Date;
  profile: UserProfile;
};

export type AuthResult = { user: PublicUser; sessionToken: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly emailDelivery: EmailDeliveryService,
  ) {}

  async register(input: RegistrationInput, clientAddress: string): Promise<{ message: string; verificationUrl?: string }> {
    const startedAt = Date.now();
    this.rateLimiter.consume('register-ip', clientAddress, 100, 60 * 60 * 1_000);
    const delivery = this.emailDelivery.getDelivery();
    const email = normalizeEmail(input.email);
    this.rateLimiter.consume('register-email', emailRateLimitKey(email), 5, 60 * 60 * 1_000);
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
      .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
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
        throw new ConflictException({ code: 'USERNAME_UNAVAILABLE', message: 'That username is unavailable.' });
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
    this.rateLimiter.consume('resend-ip', clientAddress, 100, 60 * 60 * 1_000);
    const delivery = this.emailDelivery.getDelivery();
    const email = normalizeEmail(emailValue);
    const emailKey = emailRateLimitKey(email);
    this.rateLimiter.consume('resend-cooldown', emailKey, 1, 60 * 1_000);
    this.rateLimiter.consume('resend-email', emailKey, 5, 60 * 60 * 1_000);
    const [existing] = await this.database.db
      .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!existing || existing.emailVerifiedAt) {
      return withPublicEmailResponseTiming(startedAt, { message: GENERIC_REGISTRATION_MESSAGE });
    }

    const verification = await this.issueVerification(existing.id, delivery);
    return withPublicEmailResponseTiming(startedAt, verification?.verificationUrl
      ? { message: GENERIC_REGISTRATION_MESSAGE, verificationUrl: verification.verificationUrl }
      : { message: GENERIC_REGISTRATION_MESSAGE });
  }

  async verifyEmail(token: string, clientAddress: string): Promise<AuthResult> {
    this.rateLimiter.consume('verify-ip', clientAddress, 24, 15 * 60 * 1_000);
    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(token);
    } catch {
      throw new UnauthorizedException('This verification link is invalid or expired.');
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
    if (!target) throw new UnauthorizedException('This verification link is invalid or expired.');

    const sessionToken = createOpaqueToken();
    const sessionHash = hashOpaqueToken(sessionToken);
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);

    const result = await this.database.db.transaction(async (tx) => {
      // All challenge mutations lock the owner first, avoiding a resend/verify lock-order deadlock.
      const [lockedUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, target.userId))
        .for('update')
        .limit(1);

      if (!lockedUser) return null;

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

      return this.getPublicUserWith(tx, target.userId);
    });

    if (!result) throw new UnauthorizedException('This verification link is invalid or expired.');
    return { user: result, sessionToken };
  }

  async login(input: LoginInput, clientAddress: string): Promise<AuthResult> {
    this.rateLimiter.consume('login-ip', clientAddress, 120, 15 * 60 * 1_000);
    const email = normalizeEmail(input.email);
    this.rateLimiter.consume('login-email', emailRateLimitKey(email), 10, 15 * 60 * 1_000);
    validatePassword(input.password);

    const [account] = await this.database.db
      .select({ id: users.id, passwordHash: users.passwordHash, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const passwordMatches = await verifyPassword(
      input.password,
      account?.passwordHash ?? DUMMY_PASSWORD_HASH,
    ).catch((error: unknown) => {
      if (error instanceof ScryptCapacityError) throw new ServiceUnavailableException('Authentication is busy. Try again shortly.');
      throw error;
    });

    if (!account || !passwordMatches || !account.emailVerifiedAt) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const sessionToken = createOpaqueToken();
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
    const sessionHash = hashOpaqueToken(sessionToken);
    const user = await this.database.db.transaction(async (tx) => {
      // Serialize session creation with password changes so an in-flight login cannot
      // create a valid session using a password that a concurrent reset just replaced.
      const [lockedAccount] = await tx
        .select({ passwordHash: users.passwordHash, emailVerifiedAt: users.emailVerifiedAt })
        .from(users)
        .where(eq(users.id, account.id))
        .for('update')
        .limit(1);
      if (
        !lockedAccount ||
        lockedAccount.passwordHash !== account.passwordHash ||
        !lockedAccount.emailVerifiedAt
      ) return null;
      await tx.insert(sessions).values({ userId: account.id, tokenHash: sessionHash, expiresAt });
      return this.getPublicUserWith(tx, account.id);
    });

    if (!user) throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);

    return { user, sessionToken };
  }

  async logout(sessionToken: string | null): Promise<void> {
    if (!sessionToken) return;
    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(sessionToken);
    } catch {
      return;
    }
    const now = new Date();
    await this.database.db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
  }

  async currentUser(sessionToken: string | null): Promise<PublicUser> {
    if (!sessionToken) throw new UnauthorizedException('Authentication required.');
    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(sessionToken);
    } catch {
      throw new UnauthorizedException('Authentication required.');
    }

    const [result] = await this.database.db
      .select({ userId: sessions.userId })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
          sql`${users.emailVerifiedAt} IS NOT NULL`,
        ),
      )
      .limit(1);

    if (!result) throw new UnauthorizedException('Authentication required.');
    return this.getPublicUserWith(this.database.db, result.userId);
  }

  getSessionCookieName(): string {
    return process.env.NODE_ENV === 'production' ? PROD_SESSION_COOKIE : DEV_SESSION_COOKIE;
  }

  buildSessionCookie(sessionToken: string, clear = false): string {
    const production = process.env.NODE_ENV === 'production';
    const name = production ? PROD_SESSION_COOKIE : DEV_SESSION_COOKIE;
    const maxAge = clear ? 0 : Math.floor(SESSION_LIFETIME_MS / 1_000);
    const cookie = [
      `${name}=${clear ? '' : sessionToken}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${maxAge}`,
    ];
    if (production) cookie.push('Secure');
    if (clear) cookie.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    return cookie.join('; ');
  }

  private async issueVerification(
    userId: string,
    delivery: EmailDelivery,
  ): Promise<{ verificationUrl?: string } | null> {
    const rawToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const encryptedToken = delivery.kind === 'resend' ? encryptEmailToken(rawToken) : null;
    const now = new Date();

    const active = await this.database.db.transaction(async (tx) => {
      const [lockedUser] = await tx
        .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
        .limit(1);
      if (!lockedUser || lockedUser.emailVerifiedAt) return false;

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

  private async getPublicUserWith(
    query: Pick<typeof this.database.db, 'select'>,
    userId: string,
  ): Promise<PublicUser> {
    const [result] = await query
      .select({
        id: users.id,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        username: profiles.username,
        displayName: profiles.displayName,
        bio: profiles.bio,
      })
      .from(users)
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!result?.emailVerifiedAt) throw new UnauthorizedException('Authentication required.');
    return {
      id: result.id,
      email: result.email,
      emailVerifiedAt: result.emailVerifiedAt,
      profile: {
        username: result.username,
        displayName: result.displayName,
        bio: result.bio,
      },
    };
  }
}
