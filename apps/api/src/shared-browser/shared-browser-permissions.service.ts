import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq, gt, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import type { SharedBrowserSession } from '../../../../packages/contracts/shared-browser.js';
import type { ApplicationDatabase } from '../database/database.service.js';
import { DatabaseService } from '../database/database.service.js';
import {
  roomMembers,
  rooms,
  sharedBrowserGatewayGrants,
  sharedBrowserSessions,
} from '../database/schema.js';
import {
  SharedBrowserConfigService,
  type SharedBrowserSupervisorConfiguration,
} from './shared-browser.config.service.js';
import { SharedBrowserSupervisorClient } from './shared-browser-supervisor.client.js';
import { completePendingBrowserTerminations } from './shared-browser-termination-audit.js';

type SharedBrowserTransaction = Pick<ApplicationDatabase, 'select' | 'insert' | 'update' | 'delete'>;
type SessionRow = typeof sharedBrowserSessions.$inferSelect;

export type SharedBrowserJoinCredential = { token: string; gatewayPath: string; expiresAt: string };
type SessionReply = { session: SharedBrowserSession };

const MAX_DATABASE_REVISION = 2_147_483_647;
const MAX_ACTIVE_GRANTS_PER_ACCOUNT_SESSION = 16;

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException('Shared browser is not available.');
}

function toPublicSession(row: SessionRow): SharedBrowserSession {
  return {
    id: row.id,
    roomId: row.roomId,
    status: row.status,
    controllerUserId: row.controllerUserId,
    revision: row.revision,
    startedAt: row.startedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt.toISOString(),
  };
}

async function lockRoom(tx: SharedBrowserTransaction, roomId: string) {
  const [room] = await tx
    .select({ id: rooms.id, ownerId: rooms.ownerId })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .for('update')
    .limit(1);
  if (!room) throw new NotFoundException('Room not found.');
  return room;
}

async function requireMembership(tx: SharedBrowserTransaction, roomId: string, userId: string) {
  const [membership] = await tx
    .select({ role: roomMembers.role })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1);
  if (!membership) throw new NotFoundException('Room not found.');
  return membership;
}

function assertOwner(room: { ownerId: string }, membership: { role: 'owner' | 'member' }, userId: string): void {
  if (room.ownerId !== userId || membership.role !== 'owner') {
    throw new ForbiddenException('Only the room owner can manage the shared browser.');
  }
}

@Injectable()
export class SharedBrowserPermissionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly configuration: SharedBrowserConfigService,
    private readonly supervisor: SharedBrowserSupervisorClient,
  ) {}

  async issueJoinCredential(roomId: string, sessionId: string, userId: string): Promise<SharedBrowserJoinCredential> {
    this.configuration.assertEnabled();
    const grantLifetimeMs = this.configuration.grantLifetimeMs();

    return this.database.db.transaction(async (tx) => {
      await lockRoom(tx, roomId);
      await requireMembership(tx, roomId, userId);
      const [session] = await tx
        .select()
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, roomId)))
        .for('update')
        .limit(1);
      const now = new Date();
      if (!session || session.status !== 'running' || session.expiresAt.getTime() <= now.getTime()) {
        throw new NotFoundException('Shared browser session not found.');
      }

      const token = randomBytes(32).toString('base64url');
      const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
      const expiresAt = new Date(Math.min(session.expiresAt.getTime(), now.getTime() + grantLifetimeMs));
      if (expiresAt.getTime() <= now.getTime()) throw new ConflictException('Shared browser session has expired.');

      const grantOwner = and(
        eq(sharedBrowserGatewayGrants.sessionId, sessionId),
        eq(sharedBrowserGatewayGrants.userId, userId),
      );
      await tx.delete(sharedBrowserGatewayGrants).where(and(grantOwner, or(
        lte(sharedBrowserGatewayGrants.expiresAt, now),
        // Revoked grants cannot be used again.
        isNotNull(sharedBrowserGatewayGrants.revokedAt),
      )));
      const activeGrants = await tx.select({ id: sharedBrowserGatewayGrants.id })
        .from(sharedBrowserGatewayGrants)
        .where(and(grantOwner, isNull(sharedBrowserGatewayGrants.revokedAt), gt(sharedBrowserGatewayGrants.expiresAt, now)))
        .limit(MAX_ACTIVE_GRANTS_PER_ACCOUNT_SESSION);
      if (activeGrants.length >= MAX_ACTIVE_GRANTS_PER_ACCOUNT_SESSION) {
        throw new HttpException('Too many active browser connections for this account.', HttpStatus.TOO_MANY_REQUESTS);
      }
      await tx.insert(sharedBrowserGatewayGrants).values({
        sessionId: session.id,
        userId,
        tokenHash,
        permission: session.controllerUserId === userId ? 'controller' : 'viewer',
        expiresAt,
      });

      return {
        token,
        gatewayPath: `/shared-browser/rooms/${roomId}/sessions/${sessionId}`,
        expiresAt: expiresAt.toISOString(),
      };
    });
  }

  async setController(
    roomId: string,
    sessionId: string,
    ownerId: string,
    targetUserId: string | null,
    expectedRevision: number,
  ): Promise<SessionReply> {
    this.configuration.assertEnabled();
    const supervisorConfiguration = this.configuration.supervisor();
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      const membership = await requireMembership(tx, roomId, ownerId);
      assertOwner(room, membership, ownerId);

      const [session] = await tx
        .select()
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, roomId)))
        .for('update')
        .limit(1);
      if (!session) throw new NotFoundException('Shared browser session not found.');
      if (session.status !== 'running' || session.expiresAt.getTime() <= Date.now()) {
        throw new ConflictException({ code: 'SHARED_BROWSER_SESSION_NOT_RUNNING', message: 'The shared browser session is not running.' });
      }
      if (session.revision !== expectedRevision) {
        throw new ConflictException({ code: 'SHARED_BROWSER_REVISION_CONFLICT', message: 'The shared browser controller changed.' });
      }
      if (targetUserId !== null) await requireMembership(tx, roomId, targetUserId);
      if (session.controllerUserId === targetUserId) return { row: session, changed: false };
      if (session.revision >= MAX_DATABASE_REVISION) {
        throw new ConflictException({ code: 'SHARED_BROWSER_REVISION_EXHAUSTED', message: 'The shared browser session must be restarted.' });
      }

      const revision = session.revision + 1;
      const [updated] = await tx
        .update(sharedBrowserSessions)
        .set({ controllerUserId: targetUserId, revision, updatedAt: new Date() })
        .where(eq(sharedBrowserSessions.id, sessionId))
        .returning();
      if (!updated) throw new NotFoundException('Shared browser session not found.');

      await tx
        .update(sharedBrowserGatewayGrants)
        .set({ permission: 'viewer' })
        .where(and(
          eq(sharedBrowserGatewayGrants.sessionId, sessionId),
          isNull(sharedBrowserGatewayGrants.revokedAt),
          gt(sharedBrowserGatewayGrants.expiresAt, new Date()),
        ));
      if (targetUserId !== null) {
        await tx
          .update(sharedBrowserGatewayGrants)
          .set({ permission: 'controller' })
          .where(and(
            eq(sharedBrowserGatewayGrants.sessionId, sessionId),
            eq(sharedBrowserGatewayGrants.userId, targetUserId),
            isNull(sharedBrowserGatewayGrants.revokedAt),
            gt(sharedBrowserGatewayGrants.expiresAt, new Date()),
          ));
      }
      return { row: updated, changed: true };
    });

    if (!result.changed) return { session: toPublicSession(result.row) };
    try {
      await this.supervisor.setController(supervisorConfiguration, {
        sessionId: result.row.supervisorSessionId ?? result.row.id,
        controllerUserId: targetUserId,
        revision: result.row.revision,
      });
    } catch {
      await this.failClosedAfterControllerSync(roomId, sessionId, supervisorConfiguration, result.row.revision);
      throw unavailable();
    }
    return { session: toPublicSession(result.row) };
  }

  async synchronizeAfterRoomMutation(roomId: string): Promise<void> {
    if (!this.configuration.isEnabled()) return;

    let supervisorConfiguration: SharedBrowserSupervisorConfiguration;
    try {
      supervisorConfiguration = this.configuration.supervisor();
    } catch {
      return;
    }

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const [session] = await this.database.db
        .select()
        .from(sharedBrowserSessions)
        .where(and(
          eq(sharedBrowserSessions.roomId, roomId),
          inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']),
        ))
        .limit(1);
      if (!session || session.status === 'ended' || session.status === 'failed') return;

      if (session.status === 'stopping') {
        try {
          await this.supervisor.stop(supervisorConfiguration, session.supervisorSessionId ?? session.id);
          await this.markEnded(roomId, session.id);
        } catch {
          // Grants were revoked in the room transaction; a later room mutation can retry cleanup.
        }
        return;
      }
      if (session.status !== 'running') return;

      try {
        await this.supervisor.setController(supervisorConfiguration, {
          sessionId: session.supervisorSessionId ?? session.id,
          controllerUserId: session.controllerUserId,
          revision: session.revision,
        });
      } catch {
        const [latest] = await this.database.db
          .select({ revision: sharedBrowserSessions.revision, status: sharedBrowserSessions.status })
          .from(sharedBrowserSessions)
          .where(eq(sharedBrowserSessions.id, session.id))
          .limit(1);
        if (latest?.status === 'running' && latest.revision !== session.revision) continue;
        try {
          await this.failClosedAfterControllerSync(roomId, session.id, supervisorConfiguration, session.revision);
        } catch {
          // The room mutation already revoked grants; keep the result fail-closed if cleanup is unavailable.
        }
        return;
      }

      const [latest] = await this.database.db
        .select({ revision: sharedBrowserSessions.revision, status: sharedBrowserSessions.status })
        .from(sharedBrowserSessions)
        .where(eq(sharedBrowserSessions.id, session.id))
        .limit(1);
      if (latest?.status === 'stopping') continue;
      if (latest?.status === 'running' && latest.revision !== session.revision) continue;
      return;
    }

    const [session] = await this.database.db
      .select({
        id: sharedBrowserSessions.id,
        revision: sharedBrowserSessions.revision,
        status: sharedBrowserSessions.status,
      })
      .from(sharedBrowserSessions)
      .where(and(
        eq(sharedBrowserSessions.roomId, roomId),
        inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']),
      ))
      .limit(1);
    if (session && (session.status === 'running' || session.status === 'stopping')) {
      try {
        await this.failClosedAfterControllerSync(roomId, session.id, supervisorConfiguration, session.revision);
      } catch {
        // Current grants remain revoked if the supervisor is unreachable.
      }
    }
  }

  private async failClosedAfterControllerSync(
    roomId: string,
    sessionId: string,
    supervisorConfiguration: SharedBrowserSupervisorConfiguration,
    expectedRevision?: number,
  ): Promise<void> {
    const stopping = await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) return null;
      const [session] = await tx
        .select()
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, roomId)))
        .for('update')
        .limit(1);
      if (!session || session.status === 'ended' || session.status === 'failed') return null;
      if (expectedRevision !== undefined && session.revision !== expectedRevision) return null;
      const now = new Date();
      const [updated] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'stopping', updatedAt: now })
        .where(eq(sharedBrowserSessions.id, sessionId))
        .returning();
      await tx
        .update(sharedBrowserGatewayGrants)
        .set({ revokedAt: now })
        .where(and(
          eq(sharedBrowserGatewayGrants.sessionId, sessionId),
          isNull(sharedBrowserGatewayGrants.revokedAt),
        ));
      return updated ?? null;
    });

    if (!stopping) return;
    try {
      await this.supervisor.stop(supervisorConfiguration, stopping.supervisorSessionId ?? stopping.id);
      await this.markEnded(roomId, sessionId);
    } catch {
      // The session remains stopping with every gateway grant revoked.
    }
  }

  private async markEnded(roomId: string, sessionId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) return;
      const now = new Date();
      const [ended] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'ended', endedAt: now, updatedAt: now })
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.status, 'stopping')))
        .returning({ id: sharedBrowserSessions.id });
      if (ended) await completePendingBrowserTerminations(tx, sessionId, now);
    });
  }
}
