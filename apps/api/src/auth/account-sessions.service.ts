import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { and, desc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import {
  ACCOUNT_SESSIONS_PAGE_LIMIT,
  type AccountSessionMutation,
  type AccountSessionSummary,
  type AccountSessionsResponse,
} from '../../../../packages/contracts/account-sessions.js';
import { DatabaseService } from '../database/database.service.js';
import { sessions, users } from '../database/schema.js';
import { hashOpaqueToken } from './crypto.js';

type CurrentSession = {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
};

function sessionSummary(
  session: Pick<CurrentSession, 'id' | 'createdAt' | 'expiresAt'>,
  isCurrent: boolean,
): AccountSessionSummary {
  return {
    id: session.id,
    createdAt: session.createdAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    isCurrent,
  };
}

@Injectable()
export class AccountSessionsService {
  constructor(private readonly database: DatabaseService) {}

  async list(sessionToken: string | null): Promise<AccountSessionsResponse> {
    const current = await this.requireCurrentSession(sessionToken);
    const now = new Date();
    const activeSessions = await this.database.db
      .select({ id: sessions.id, createdAt: sessions.createdAt, expiresAt: sessions.expiresAt })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, current.userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
        ),
      )
      .orderBy(desc(sql<boolean>`${sessions.id} = ${current.id}`), desc(sessions.createdAt), desc(sessions.id))
      .limit(ACCOUNT_SESSIONS_PAGE_LIMIT + 1);
    if (!activeSessions.some((session) => session.id === current.id)) {
      throw new UnauthorizedException('Authentication required.');
    }

    return {
      sessions: activeSessions
        .slice(0, ACCOUNT_SESSIONS_PAGE_LIMIT)
        .map((session) => sessionSummary(session, session.id === current.id)),
      hasMore: activeSessions.length > ACCOUNT_SESSIONS_PAGE_LIMIT,
    };
  }

  async mutate(sessionToken: string | null, mutation: AccountSessionMutation): Promise<void> {
    const current = await this.requireCurrentSession(sessionToken);
    if ('sessionId' in mutation && mutation.sessionId === current.id) {
      throw new BadRequestException('The current session cannot be revoked here. Sign out on this device instead.');
    }

    await this.database.db.transaction(async (tx) => {
      // Keep the user-before-sessions lock order used by login and password reset.
      const [account] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, current.userId))
        .for('update')
        .limit(1);
      if (!account) throw new UnauthorizedException('Authentication required.');

      const [activeCurrentSession] = await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(
          and(
            eq(sessions.id, current.id),
            eq(sessions.userId, account.id),
            eq(sessions.tokenHash, current.tokenHash),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, new Date()),
          ),
        )
        .for('update')
        .limit(1);
      if (!activeCurrentSession) throw new UnauthorizedException('Authentication required.');

      const now = new Date();
      const activeSessionScope = and(
        eq(sessions.userId, account.id),
        ne(sessions.id, current.id),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      );

      if ('sessionId' in mutation) {
        await tx
          .update(sessions)
          .set({ revokedAt: now })
          .where(and(activeSessionScope, eq(sessions.id, mutation.sessionId)));
        return;
      }

      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(activeSessionScope);
    });
  }

  private async requireCurrentSession(sessionToken: string | null): Promise<CurrentSession> {
    if (!sessionToken) throw new UnauthorizedException('Authentication required.');

    let tokenHash: string;
    try {
      tokenHash = hashOpaqueToken(sessionToken);
    } catch {
      throw new UnauthorizedException('Authentication required.');
    }

    const [current] = await this.database.db
      .select({
        id: sessions.id,
        userId: sessions.userId,
        tokenHash: sessions.tokenHash,
        createdAt: sessions.createdAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!current) throw new UnauthorizedException('Authentication required.');
    return current;
  }
}
