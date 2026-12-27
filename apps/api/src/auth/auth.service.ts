import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, gt, isNotNull, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { sessions, users } from '../database/schema.js';
import {
  createOpaqueToken,
  hashOpaqueToken,
  ScryptCapacityError,
  verifyPassword,
} from './crypto.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { emailRateLimitKey, normalizeEmail, validatePassword } from './auth-validation.js';
import { getPublicUserWith } from './auth-user-query.js';
import type { AuthResult, LoginInput, PublicUser } from './auth.types.js';
import { AUTH_SESSION_LIFETIME_MS } from './auth.constants.js';

const DEV_SESSION_COOKIE = 'watch_session';
const PROD_SESSION_COOKIE = '__Host-watch_session';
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

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async login(input: LoginInput, clientAddress: string): Promise<AuthResult> {
    await this.rateLimiter.consumeShared('login-ip', clientAddress, 120, 15 * 60 * 1_000);
    const email = normalizeEmail(input.email);
    await this.rateLimiter.consumeShared('login-email', emailRateLimitKey(email), 10, 15 * 60 * 1_000);
    validatePassword(input.password);

    const [account] = await this.database.db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
        emailVerifiedAt: users.emailVerifiedAt,
        deletedAt: users.deletedAt,
      })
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

    if (!account || !passwordMatches || !account.emailVerifiedAt || account.deletedAt) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const sessionToken = createOpaqueToken();
    const expiresAt = new Date(Date.now() + AUTH_SESSION_LIFETIME_MS);
    const sessionHash = hashOpaqueToken(sessionToken);
    const user = await this.database.db.transaction(async (tx) => {
      // Serialize session creation with password changes so an in-flight login cannot
      // create a valid session using a password that a concurrent reset just replaced.
      const [lockedAccount] = await tx
        .select({
          passwordHash: users.passwordHash,
          email: users.email,
          emailVerifiedAt: users.emailVerifiedAt,
          deletedAt: users.deletedAt,
        })
        .from(users)
        .where(eq(users.id, account.id))
        .for('update')
        .limit(1);
      if (
        !lockedAccount ||
        lockedAccount.passwordHash !== account.passwordHash ||
        lockedAccount.email !== email ||
        !lockedAccount.emailVerifiedAt ||
        lockedAccount.deletedAt
      ) return null;
      await tx.insert(sessions).values({ userId: account.id, tokenHash: sessionHash, expiresAt });
      return getPublicUserWith(tx, account.id);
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
          or(eq(users.isGuest, true), and(isNotNull(users.email), isNotNull(users.passwordHash))),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);

    if (!result) throw new UnauthorizedException('Authentication required.');
    return getPublicUserWith(this.database.db, result.userId);
  }

  getSessionCookieName(): string {
    return process.env.NODE_ENV === 'production' ? PROD_SESSION_COOKIE : DEV_SESSION_COOKIE;
  }

  buildSessionCookie(sessionToken: string, clear = false): string {
    const production = process.env.NODE_ENV === 'production';
    const name = production ? PROD_SESSION_COOKIE : DEV_SESSION_COOKIE;
    const maxAge = clear ? 0 : Math.floor(AUTH_SESSION_LIFETIME_MS / 1_000);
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
}
