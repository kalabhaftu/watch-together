import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { authChallenges, profiles, sessions, users } from '../database/schema.js';
import {
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  ScryptCapacityError,
  verifyPassword,
} from './crypto.js';
import { AuthRateLimiter } from './rate-limiter.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const PASSWORD_MIN_CHARACTERS = 12;
const PASSWORD_MAX_BYTES = 1_024;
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

type EmailDelivery =
  | { kind: 'resend'; apiKey: string; from: string; webUrl: URL }
  | { kind: 'development-link'; webUrl: URL };

type EmailDeliveryFailure = { status: number | null };

export type RegistrationInput = {
  email: string;
  password: string;
  username: string;
  displayName: string;
};

export type LoginInput = { email: string; password: string };

export type UpdateProfileInput = { username?: string; displayName?: string };
export type UpdateSettingsInput = { showPresenceToFriends?: boolean; customStatus?: string | null };
export type UserSettings = { showPresenceToFriends: boolean; customStatus: string | null };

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

function normalizeEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (email.length > 320 || !EMAIL_PATTERN.test(email)) {
    throw new BadRequestException('Enter a valid email address.');
  }
  return email;
}

function normalizeUsername(value: string): string {
  const username = value.trim().toLowerCase();
  if (!USERNAME_PATTERN.test(username)) {
    throw new BadRequestException('Username must be 3–24 characters using letters, numbers, and underscores.');
  }
  return username;
}

function normalizeDisplayName(value: string): string {
  const displayName = value.trim();
  if (displayName.length < 1 || displayName.length > 50 || Buffer.byteLength(displayName, 'utf8') > 200) {
    throw new BadRequestException('Display name must be 1–50 characters.');
  }
  return displayName;
}

function validatePassword(password: string): void {
  if (Array.from(password).length < PASSWORD_MIN_CHARACTERS) {
    throw new BadRequestException(`Password must be at least ${PASSWORD_MIN_CHARACTERS} characters.`);
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new BadRequestException(`Password must not exceed ${PASSWORD_MAX_BYTES} UTF-8 bytes.`);
  }
}

function canonicalWebUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const development = process.env.NODE_ENV === 'development';
    const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (
      (url.protocol !== 'https:' && !(development && localHost && url.protocol === 'http:')) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error) || !('constraint' in error)) {
    return false;
  }
  return error.code === '23505' && error.constraint === constraint;
}

function safeEmailFailure(error: unknown): EmailDeliveryFailure {
  if (typeof error !== 'object' || error === null || !('status' in error)) return { status: null };
  return typeof error.status === 'number' && Number.isInteger(error.status)
    ? { status: error.status }
    : { status: null };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async register(input: RegistrationInput, clientAddress: string): Promise<{ message: string; verificationUrl?: string }> {
    this.rateLimiter.consume('register-ip', clientAddress, 100, 60 * 60 * 1_000);
    const delivery = this.getEmailDelivery();
    const email = normalizeEmail(input.email);
    this.rateLimiter.consume('register-email', this.emailRateKey(email), 5, 60 * 60 * 1_000);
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
        const verification = await this.issueVerification(existing.id, email, delivery);
        return verification?.verificationUrl
          ? { message: GENERIC_REGISTRATION_MESSAGE, verificationUrl: verification.verificationUrl }
          : { message: GENERIC_REGISTRATION_MESSAGE };
      }
      return { message: GENERIC_REGISTRATION_MESSAGE };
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
        return { message: GENERIC_REGISTRATION_MESSAGE };
      }
      if (isUniqueViolation(error, 'profiles_username_lower_unique')) {
        throw new ConflictException({ code: 'USERNAME_UNAVAILABLE', message: 'That username is unavailable.' });
      }
      throw error;
    }

    // Create a fresh challenge so only the value sent after the committed account transaction is usable.
    const verification = await this.issueVerification(createdUserId, email, delivery);
    return verification?.verificationUrl
      ? { message: GENERIC_REGISTRATION_MESSAGE, verificationUrl: verification.verificationUrl }
      : { message: GENERIC_REGISTRATION_MESSAGE };
  }

  async resendVerification(emailValue: string, clientAddress: string): Promise<{ message: string; verificationUrl?: string }> {
    this.rateLimiter.consume('resend-ip', clientAddress, 100, 60 * 60 * 1_000);
    const delivery = this.getEmailDelivery();
    const email = normalizeEmail(emailValue);
    const emailKey = this.emailRateKey(email);
    this.rateLimiter.consume('resend-cooldown', emailKey, 1, 60 * 1_000);
    this.rateLimiter.consume('resend-email', emailKey, 5, 60 * 60 * 1_000);
    const [existing] = await this.database.db
      .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!existing || existing.emailVerifiedAt) return { message: GENERIC_REGISTRATION_MESSAGE };

    const verification = await this.issueVerification(existing.id, email, delivery);
    return verification?.verificationUrl
      ? { message: GENERIC_REGISTRATION_MESSAGE, verificationUrl: verification.verificationUrl }
      : { message: GENERIC_REGISTRATION_MESSAGE };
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
    this.rateLimiter.consume('login-email', this.emailRateKey(email), 10, 15 * 60 * 1_000);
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
      await tx.insert(sessions).values({ userId: account.id, tokenHash: sessionHash, expiresAt });
      return this.getPublicUserWith(tx, account.id);
    });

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

  async updateProfile(
    sessionToken: string | null,
    input: UpdateProfileInput,
  ): Promise<PublicUser> {
    const currentUser = await this.currentUser(sessionToken);
    this.rateLimiter.consume('profile-update', currentUser.id, 20, 60 * 60 * 1_000);

    const changes = {
      ...(input.username === undefined ? {} : { username: normalizeUsername(input.username) }),
      ...(input.displayName === undefined ? {} : { displayName: normalizeDisplayName(input.displayName) }),
    };
    if (!Object.keys(changes).length) throw new BadRequestException('Provide a username or display name to update.');

    try {
      await this.database.db
        .update(profiles)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(profiles.userId, currentUser.id));
    } catch (error) {
      if (isUniqueViolation(error, 'profiles_username_lower_unique')) {
        throw new ConflictException({ code: 'USERNAME_UNAVAILABLE', message: 'That username is unavailable.' });
      }
      throw error;
    }

    return this.getPublicUserWith(this.database.db, currentUser.id);
  }

  async settings(sessionToken: string | null): Promise<UserSettings> {
    const currentUser = await this.currentUser(sessionToken);
    const [profile] = await this.database.db
      .select({ showPresenceToFriends: profiles.showPresenceToFriends, customStatus: profiles.customStatus })
      .from(profiles)
      .where(eq(profiles.userId, currentUser.id))
      .limit(1);
    return {
      showPresenceToFriends: profile?.showPresenceToFriends ?? true,
      customStatus: profile?.customStatus ?? null,
    };
  }

  async updateSettings(
    sessionToken: string | null,
    input: UpdateSettingsInput,
  ): Promise<UserSettings> {
    const currentUser = await this.currentUser(sessionToken);
    this.rateLimiter.consume('settings-update', currentUser.id, 20, 60 * 60 * 1_000);
    const [profile] = await this.database.db
      .update(profiles)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(profiles.userId, currentUser.id))
      .returning({ showPresenceToFriends: profiles.showPresenceToFriends, customStatus: profiles.customStatus });
    return {
      showPresenceToFriends: profile?.showPresenceToFriends ?? true,
      customStatus: profile?.customStatus ?? null,
    };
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

  private getEmailDelivery(): EmailDelivery {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim();
    const webUrl = canonicalWebUrl(process.env.WEB_URL);

    if (apiKey && from && webUrl) return { kind: 'resend', apiKey, from, webUrl };
    if (process.env.NODE_ENV === 'development' && process.env.AUTH_DEV_EMAIL_LINKS === 'true' && webUrl) {
      return { kind: 'development-link', webUrl };
    }
    throw new ServiceUnavailableException('Email verification is not configured.');
  }

  private emailRateKey(email: string): string {
    return createHash('sha256').update(email).digest('hex');
  }

  private async issueVerification(
    userId: string,
    email: string,
    delivery: EmailDelivery,
  ): Promise<{ verificationUrl?: string } | null> {
    const rawToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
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
      return true;
    });

    if (!active) return null;

    const verificationUrl = new URL('/verify', delivery.webUrl);
    verificationUrl.hash = `token=${rawToken}`;
    if (delivery.kind === 'development-link') return { verificationUrl: verificationUrl.toString() };

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${delivery.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: delivery.from,
          to: [email],
          subject: 'Verify your Watch account',
          text: `Use this link to verify your email address: ${verificationUrl.toString()}`,
          html: `<p>Use the link below to verify your email address.</p><p><a href="${verificationUrl.toString()}">Verify email</a></p><p>This link expires in 30 minutes.</p>`,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        const status = response.status;
        await response.body?.cancel().catch(() => undefined);
        this.logger.warn(`Verification email delivery failed (HTTP ${status}).`);
      } else {
        await response.body?.cancel().catch(() => undefined);
      }
    } catch (error) {
      const failure = safeEmailFailure(error);
      this.logger.warn(
        `Verification email delivery failed${failure.status ? ` (HTTP ${failure.status})` : ''}.`,
      );
    }

    // Keep registration/resend responses indistinguishable when delivery fails or an account exists.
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
