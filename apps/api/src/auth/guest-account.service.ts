import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { profiles, sessions, users } from '../database/schema.js';
import { AUTH_SESSION_LIFETIME_MS } from './auth.constants.js';
import { getPublicUserWith } from './auth-user-query.js';
import { AuthService } from './auth.service.js';
import { AccountRegistrationService } from './account-registration.service.js';
import type { PublicUser } from './auth.types.js';
import { createOpaqueToken, hashOpaqueToken, hashPassword, ScryptCapacityError } from './crypto.js';
import { isUniqueViolation } from './database-errors.js';
import { EmailDeliveryService } from './email-delivery.service.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { emailRateLimitKey, normalizeEmail, validatePassword } from './auth-validation.js';

const guestAdjectives = [
  'Sunny', 'Cozy', 'Kind', 'Sweet', 'Brave', 'Lucky', 'Rosy', 'Jolly', 'Fresh', 'Calm', 'Warm', 'Happy',
  'Silly', 'Merry', 'Fuzzy', 'Soft', 'Vivid', 'Juicy', 'Spicy', 'Swift', 'Chill', 'Noble', 'Peppy', 'Glowy',
  'Quiet', 'Bright', 'Gentle', 'Mellow', 'Silver', 'Golden', 'Amber', 'Coral', 'Velvet', 'Clever', 'Breezy',
  'Dreamy', 'Lively', 'Misty', 'Dusty', 'Tiny', 'Bold', 'Zesty', 'Frosty', 'Lunar', 'Solar', 'Dapper',
  'Mighty', 'Bouncy', 'Neon', 'Wild', 'Dewy', 'Jazzy', 'Fierce', 'Sonic', 'Plucky', 'Dandy', 'Fluffy',
];
const guestFruits = [
  'Peach', 'Apple', 'Mango', 'Kiwi', 'Berry', 'Lemon', 'Melon', 'Grape', 'Plum', 'Pear', 'Olive', 'Guava',
  'Lime', 'Coco', 'Fig', 'Date', 'Lichi', 'Nashi', 'Mamey', 'Yuzu', 'Nance', 'Salak', 'Ugli', 'Mora',
];
const guestTreats = [
  'Honey', 'Fudge', 'Cocoa', 'Mochi', 'Candy', 'Sugar', 'Maple', 'Donut', 'Jelly', 'Syrup', 'Latte', 'Chai',
  'Crumb', 'Torte', 'Taffy', 'Babka', 'Prune', 'Pecan', 'Cream', 'Wafer', 'Scone', 'Bun', 'Crepe', 'Choco',
];
const guestNouns = [...guestFruits, ...guestTreats,
  'Willow', 'Clover', 'Mapleleaf', 'River', 'Meadow', 'Robin', 'Finch', 'Otter', 'Panda', 'Fox',
  'Sparrow', 'Birch', 'Cloud', 'Pebble', 'Ripple', 'Star', 'Moon', 'Daisy', 'Tulip', 'Lark',
  'Falcon', 'Fern', 'Ivy', 'Reed', 'Brook', 'Sage', 'Aspen', 'Juniper', 'Moss', 'Dove',
];
const GENERIC_UPGRADE_MESSAGE = 'Check your email to verify this address. Your rooms, history and watchlist stay on this account.';
class GeneratedUsernameConflict extends Error {}

@Injectable()
export class GuestAccountService {
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly emailDelivery: EmailDeliveryService,
    private readonly registration: AccountRegistrationService,
  ) {}

  async start(
    existingToken: string | null,
    clientAddress: string,
  ): Promise<{ user: PublicUser; sessionToken?: string }> {
    if (existingToken) {
      const viewer = await this.auth.currentUser(existingToken).catch((error: unknown) => {
        if (error instanceof UnauthorizedException) return null;
        throw error;
      });
      if (viewer?.isGuest) return { user: viewer };
      if (viewer) throw new ConflictException('Sign out before starting a guest account.');
    }
    await this.rateLimiter.consumeShared('guest-start-ip', clientAddress, 12, 15 * 60 * 1_000);

    const sessionToken = createOpaqueToken();
    const tokenHash = hashOpaqueToken(sessionToken);
    const expiresAt = new Date(Date.now() + AUTH_SESSION_LIFETIME_MS);
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const userId = randomUUID();
      const adjective = guestAdjectives[randomInt(guestAdjectives.length)]!;
      const noun = guestNouns[randomInt(guestNouns.length)]!;
      const displayName = `${adjective} ${noun}`;
      const username = `${adjective.toLowerCase()}_${noun.toLowerCase()}`;
      try {
        const user = await this.database.db.transaction(async (tx) => {
          await tx.insert(users).values({ id: userId, isGuest: true });
          const [profile] = await tx.insert(profiles).values({
            userId,
            username,
            displayName,
            showPresenceToFriends: true,
          }).onConflictDoNothing().returning({ userId: profiles.userId });
          if (!profile) throw new GeneratedUsernameConflict();
          await tx.insert(sessions).values({ userId, tokenHash, expiresAt });
          return getPublicUserWith(tx, userId);
        });
        return { user, sessionToken };
      } catch (error) {
        if (!(error instanceof GeneratedUsernameConflict)) throw error;
      }
    }
    throw new ServiceUnavailableException('Could not generate a guest account. Try again.');
  }

  async upgrade(
    sessionToken: string | null,
    emailValue: string,
    password: string,
    clientAddress: string,
  ): Promise<{ user: PublicUser; message: string; verificationUrl?: string }> {
    const viewer = await this.auth.currentUser(sessionToken);
    if (!viewer.isGuest) {
      throw new ConflictException({
        code: 'NOT_GUEST_ACCOUNT',
        message: 'This account has already been upgraded.',
      });
    }

    await this.rateLimiter.consumeShared('guest-upgrade-ip', clientAddress, 12, 15 * 60 * 1_000);
    await this.rateLimiter.consumeShared('guest-upgrade-account', viewer.id, 5, 60 * 60 * 1_000);
    const email = normalizeEmail(emailValue);
    await this.rateLimiter.consumeShared('guest-upgrade-email', emailRateLimitKey(email), 20, 60 * 60 * 1_000);
    validatePassword(password);
    const delivery = this.emailDelivery.getDelivery();

    let passwordHash: string;
    try {
      passwordHash = await hashPassword(password);
    } catch (error) {
      if (error instanceof ScryptCapacityError) {
        throw new ServiceUnavailableException('Authentication is busy. Try again shortly.');
      }
      throw error;
    }

    try {
      await this.database.db.transaction(async (tx) => {
        const [account] = await tx
          .select({ id: users.id, isGuest: users.isGuest, deletedAt: users.deletedAt })
          .from(users)
          .where(eq(users.id, viewer.id))
          .for('update')
          .limit(1);
        if (!account || account.deletedAt) throw new UnauthorizedException('Authentication required.');
        if (!account.isGuest) {
          throw new ConflictException({
            code: 'NOT_GUEST_ACCOUNT',
            message: 'This account has already been upgraded.',
          });
        }
        await tx
          .update(users)
          .set({
            email,
            passwordHash,
            isGuest: false,
            emailVerifiedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(users.id, viewer.id));
      });
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_lower_unique')) {
        throw new ConflictException({
          code: 'EMAIL_UNAVAILABLE',
          message: 'That email address is unavailable. Try another or sign in.',
        });
      }
      throw error;
    }

    const verification = await this.registration.issueVerification(viewer.id, delivery);
    const user = await this.auth.currentUser(sessionToken);
    return {
      user,
      message: GENERIC_UPGRADE_MESSAGE,
      ...(verification?.verificationUrl ? { verificationUrl: verification.verificationUrl } : {}),
    };
  }
}
