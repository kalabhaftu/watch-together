import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { MIN_SHARED_BROWSER_DURATION_SECONDS, type SharedBrowserOptionsResponse } from '../../../../packages/contracts/shared-browser.js';
import type { SharedBrowserCloudProfilesResponse } from '../../../../packages/contracts/shared-browser-cloud-profiles.js';
import type { SharedBrowserScreenPresetsResponse } from '../../../../packages/contracts/shared-browser-screen-presets.js';
import type {
  SharedBrowserScreenPreset,
  SharedBrowserSession,
  SharedBrowserStatus,
} from '../../../../packages/contracts/shared-browser.js';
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
import { SharedBrowserPermissionsService, type SharedBrowserJoinCredential } from './shared-browser-permissions.service.js';
import { SharedBrowserCapacityException, SharedBrowserSupervisorClient } from './shared-browser-supervisor.client.js';
import { completePendingBrowserTerminations } from './shared-browser-termination-audit.js';

type SharedBrowserTransaction = Pick<ApplicationDatabase, 'select' | 'insert' | 'update'>;
type RoomLockQuery = Pick<ApplicationDatabase, 'select'>;
type SessionRow = typeof sharedBrowserSessions.$inferSelect;

type SessionReply = { session: SharedBrowserSession };
type StartReservation = { row: SessionRow; created: boolean };

const ACTIVE_STATUSES: SharedBrowserStatus[] = ['starting', 'running', 'stopping'];
const MAX_DATABASE_REVISION = 2_147_483_647;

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

async function lockRoom(query: RoomLockQuery, roomId: string) {
  const [room] = await query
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

function futureDate(lifetimeMs: number): Date {
  const value = new Date(Date.now() + lifetimeMs);
  if (!Number.isFinite(value.getTime())) throw unavailable();
  return value;
}

@Injectable()
export class SharedBrowserLifecycleService {
  constructor(
    private readonly database: DatabaseService,
    private readonly configuration: SharedBrowserConfigService,
    private readonly supervisor: SharedBrowserSupervisorClient,
    private readonly permissions: SharedBrowserPermissionsService,
  ) {}

  assertEnabled(): void {
    this.configuration.assertEnabled();
  }

  async options(roomId: string, userId: string): Promise<SharedBrowserOptionsResponse> {
    this.configuration.assertEnabled();
    await requireMembership(this.database.db, roomId, userId);
    const defaultDurationSeconds = this.configuration.sessionLifetimeMs() / 1_000;
    const maximumDurationSeconds = this.configuration.maximumSessionLifetimeMs() / 1_000;
    return {
      defaultDurationSeconds,
      maximumDurationSeconds,
      minimumDurationSeconds: maximumDurationSeconds < MIN_SHARED_BROWSER_DURATION_SECONDS ? null : MIN_SHARED_BROWSER_DURATION_SECONDS,
    };
  }

  async cloudProfiles(roomId: string, userId: string): Promise<SharedBrowserCloudProfilesResponse> {
    this.configuration.assertEnabled();
    await requireMembership(this.database.db, roomId, userId);
    return this.supervisor.cloudProfiles(this.configuration.supervisor());
  }

  async screenPresets(roomId: string, userId: string): Promise<SharedBrowserScreenPresetsResponse> {
    this.configuration.assertEnabled();
    await requireMembership(this.database.db, roomId, userId);
    return this.supervisor.screenPresets(this.configuration.supervisor());
  }

  async start(
    roomId: string, userId: string, requestId: string, screen?: SharedBrowserScreenPreset,
    durationSeconds?: number, cloudProfileId?: string,
  ): Promise<SessionReply> {
    this.configuration.assertEnabled();
    const defaultLifetimeMs = this.configuration.sessionLifetimeMs();
    const maximumLifetimeMs = this.configuration.maximumSessionLifetimeMs();
    const supervisorConfiguration = this.configuration.supervisor();
    await this.stopExpiredSession(roomId, userId, supervisorConfiguration);
    // stopExpiredSession also verifies ownership before any supervisor request.
    if (cloudProfileId !== undefined) {
      const { profiles } = await this.supervisor.cloudProfiles(supervisorConfiguration);
      if (!profiles.some((profile) => profile.id === cloudProfileId)) {
        throw new BadRequestException('The requested shared browser cloud profile is unavailable.');
      }
    }
    const reservation = await this.reserveStart(
      roomId, userId, requestId, defaultLifetimeMs, maximumLifetimeMs, screen, durationSeconds, cloudProfileId,
    );
    if (!reservation.created) return { session: toPublicSession(reservation.row) };

    const input = {
      sessionId: reservation.row.supervisorSessionId ?? reservation.row.id,
      roomId,
      expiresAt: reservation.row.expiresAt.toISOString(),
      ...(reservation.row.screenPreset ? { screen: reservation.row.screenPreset } : {}),
      ...(reservation.row.requestedCloudProfileId ? { cloudProfileId: reservation.row.requestedCloudProfileId } : {}),
    };
    try {
      const ready = await this.supervisor.start(supervisorConfiguration, input);
      if (!ready) return { session: toPublicSession(reservation.row) };
    } catch (error) {
      await this.stopFailedStart(roomId, reservation.row.id, supervisorConfiguration, input.sessionId);
      if (error instanceof SharedBrowserCapacityException) throw error;
      throw unavailable();
    }

    try {
      const running = await this.markRunning(roomId, reservation.row.id);
      if (running) return { session: toPublicSession(running) };
    } catch {
      await this.stopFailedStart(roomId, reservation.row.id, supervisorConfiguration, input.sessionId);
      throw unavailable();
    }

    // A stop or room deletion may have won while the supervisor was starting.
    await this.stopFailedStart(roomId, reservation.row.id, supervisorConfiguration, input.sessionId);
    const latest = await this.sessionById(roomId, reservation.row.id);
    if (!latest) throw new NotFoundException('Shared browser session not found.');
    return { session: toPublicSession(latest) };
  }

  async get(roomId: string, userId: string): Promise<{ session: SharedBrowserSession | null }> {
    this.configuration.assertEnabled();
    // Read membership and session in one snapshot without locking the room on every poll.
    // Mutations and credential issuance retain their separate locking and permission checks.
    const [result] = await this.database.db
      .select({ session: sharedBrowserSessions })
      .from(roomMembers)
      .innerJoin(rooms, eq(rooms.id, roomMembers.roomId))
      .leftJoin(sharedBrowserSessions, and(
        eq(sharedBrowserSessions.roomId, rooms.id),
        inArray(sharedBrowserSessions.status, ACTIVE_STATUSES),
      ))
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1);
    if (!result) throw new NotFoundException('Room not found.');
    const row = result.session;
    return { session: row && row.expiresAt.getTime() > Date.now() ? toPublicSession(row) : null };
  }

  async issueJoinCredential(roomId: string, sessionId: string, userId: string): Promise<SharedBrowserJoinCredential> {
    return this.permissions.issueJoinCredential(roomId, sessionId, userId);
  }

  async setController(
    roomId: string,
    sessionId: string,
    ownerId: string,
    targetUserId: string | null,
    expectedRevision: number,
  ): Promise<SessionReply> {
    return this.permissions.setController(roomId, sessionId, ownerId, targetUserId, expectedRevision);
  }

  async synchronizeAfterRoomMutation(roomId: string): Promise<void> {
    await this.permissions.synchronizeAfterRoomMutation(roomId);
  }

  /** Best-effort supervisor cleanup for sessions whose room rows were cascaded away. */
  async stopSessionsForDeletedRooms(
    sessions: ReadonlyArray<{ id: string; supervisorSessionId: string | null }>,
  ): Promise<void> {
    if (sessions.length === 0) return;
    let supervisorConfiguration: SharedBrowserSupervisorConfiguration;
    try {
      supervisorConfiguration = this.configuration.supervisorForCleanup();
    } catch {
      throw unavailable();
    }

    const results = await Promise.allSettled(
      sessions.map((session) => this.supervisor.stop(supervisorConfiguration, session.supervisorSessionId ?? session.id)),
    );
    if (results.some((result) => result.status === 'rejected')) throw unavailable();
  }

  async stop(roomId: string, sessionId: string, ownerId: string): Promise<SessionReply> {
    this.configuration.assertEnabled();
    this.configuration.supervisor();
    const reservation = await this.reserveStop(roomId, sessionId, ownerId);
    if (!reservation.shouldStop) return { session: toPublicSession(reservation.row) };

    return this.finishReservedStop(roomId, sessionId);
  }

  // Internal callers must first authorize and atomically reserve the stop and revoke grants.
  async finishReservedStop(roomId: string, sessionId: string): Promise<SessionReply> {
    const supervisorConfiguration = this.configuration.supervisorForCleanup();
    const reservation = await this.sessionById(roomId, sessionId);
    if (!reservation) throw new NotFoundException('Shared browser session not found.');
    if (reservation.status === 'ended') return { session: toPublicSession(reservation) };
    if (reservation.status !== 'stopping') throw new ConflictException('Shared browser stop was not reserved.');

    try {
      await this.supervisor.stop(
        supervisorConfiguration,
        reservation.supervisorSessionId ?? reservation.id,
      );
    } catch {
      throw unavailable();
    }

    const ended = await this.markEnded(roomId, sessionId);
    if (ended) return { session: toPublicSession(ended) };
    const latest = await this.sessionById(roomId, sessionId);
    if (!latest || latest.status !== 'ended') throw unavailable();
    return { session: toPublicSession(latest) };
  }

  private async reserveStart(
    roomId: string, userId: string, requestId: string, defaultLifetimeMs: number, maximumLifetimeMs: number,
    screen?: SharedBrowserScreenPreset, durationSeconds?: number, cloudProfileId?: string,
  ): Promise<StartReservation> {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      const membership = await requireMembership(tx, roomId, userId);
      assertOwner(room, membership, userId);

      const [sameRequest] = await tx
        .select()
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.roomId, roomId), eq(sharedBrowserSessions.requestId, requestId)))
        .for('update')
        .limit(1);
      if (sameRequest) {
        if (sameRequest.screenPreset !== (screen ?? null)) {
          throw new ConflictException('This request ID was already used with a different screen preset.');
        }
        if (sameRequest.requestedDurationSeconds !== (durationSeconds ?? null)) {
          throw new ConflictException('This request ID was already used with a different duration.');
        }
        if (sameRequest.requestedCloudProfileId !== (cloudProfileId ?? null)) {
          throw new ConflictException('This request ID was already used with a different cloud profile.');
        }
        return { row: sameRequest, created: false };
      }

      const lifetimeMs = durationSeconds === undefined ? defaultLifetimeMs : durationSeconds * 1_000;
      if (lifetimeMs > maximumLifetimeMs) {
        throw new BadRequestException('The requested duration exceeds the configured shared browser limit.');
      }

      const [active] = await tx
        .select({ id: sharedBrowserSessions.id })
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.roomId, roomId), inArray(sharedBrowserSessions.status, ACTIVE_STATUSES)))
        .for('update')
        .limit(1);
      if (active) {
        throw new ConflictException({
          code: 'SHARED_BROWSER_SESSION_ALREADY_ACTIVE',
          message: 'This room already has an active shared browser session.',
        });
      }

      const id = randomUUID();
      const [created] = await tx
        .insert(sharedBrowserSessions)
        .values({
          id,
          roomId,
          initiatedByUserId: userId,
          controllerUserId: userId,
          requestId,
          screenPreset: screen ?? null,
          requestedDurationSeconds: durationSeconds ?? null,
          requestedCloudProfileId: cloudProfileId ?? null,
          supervisorSessionId: id,
          status: 'starting',
          revision: 1,
          expiresAt: futureDate(lifetimeMs),
        })
        .returning();
      if (!created) throw unavailable();
      return { row: created, created: true };
    });
  }

  private async stopExpiredSession(
    roomId: string,
    ownerId: string,
    supervisorConfiguration: SharedBrowserSupervisorConfiguration,
  ): Promise<void> {
    const expired = await this.database.db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      const membership = await requireMembership(tx, roomId, ownerId);
      assertOwner(room, membership, ownerId);
      const [session] = await tx
        .select()
        .from(sharedBrowserSessions)
        .where(and(eq(sharedBrowserSessions.roomId, roomId), inArray(sharedBrowserSessions.status, ACTIVE_STATUSES)))
        .for('update')
        .limit(1);
      if (!session || session.expiresAt.getTime() > Date.now()) return null;

      const now = new Date();
      const [stopping] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'stopping', updatedAt: now })
        .where(eq(sharedBrowserSessions.id, session.id))
        .returning();
      await tx
        .update(sharedBrowserGatewayGrants)
        .set({ revokedAt: now })
        .where(and(
          eq(sharedBrowserGatewayGrants.sessionId, session.id),
          isNull(sharedBrowserGatewayGrants.revokedAt),
        ));
      return stopping ?? null;
    });

    if (!expired) return;
    try {
      await this.supervisor.stop(supervisorConfiguration, expired.supervisorSessionId ?? expired.id);
    } catch {
      throw unavailable();
    }
    await this.markEnded(roomId, expired.id);
  }

  private async reserveStop(
    roomId: string,
    sessionId: string,
    ownerId: string,
  ): Promise<{ row: SessionRow; shouldStop: boolean }> {
    return this.database.db.transaction(async (tx) => {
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
      if (session.status === 'ended' || session.status === 'failed') return { row: session, shouldStop: false };

      const now = new Date();
      const [stopping] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'stopping', updatedAt: now })
        .where(eq(sharedBrowserSessions.id, sessionId))
        .returning();
      if (!stopping) throw new NotFoundException('Shared browser session not found.');
      await tx
        .update(sharedBrowserGatewayGrants)
        .set({ revokedAt: now })
        .where(and(
          eq(sharedBrowserGatewayGrants.sessionId, sessionId),
          isNull(sharedBrowserGatewayGrants.revokedAt),
        ));
      return { row: stopping, shouldStop: true };
    });
  }

  private async markRunning(roomId: string, sessionId: string): Promise<SessionRow | null> {
    return this.database.db.transaction(async (tx) => {
      await lockRoom(tx, roomId);
      const [running] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'running', startedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.status, 'starting')))
        .returning();
      return running ?? null;
    });
  }

  private async markStartStopping(roomId: string, sessionId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) return;
      const now = new Date();
      await tx
        .update(sharedBrowserSessions)
        .set({ status: 'stopping', updatedAt: now })
        .where(and(
          eq(sharedBrowserSessions.id, sessionId),
          inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']),
        ));
      await tx
        .update(sharedBrowserGatewayGrants)
        .set({ revokedAt: now })
        .where(and(
          eq(sharedBrowserGatewayGrants.sessionId, sessionId),
          isNull(sharedBrowserGatewayGrants.revokedAt),
        ));
    });
  }

  private async markStartFailed(roomId: string, sessionId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) return;
      const now = new Date();
      const [failed] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'failed', endedAt: now, updatedAt: now })
        .where(and(
          eq(sharedBrowserSessions.id, sessionId),
          inArray(sharedBrowserSessions.status, ['starting', 'running', 'stopping']),
        )).returning({ id: sharedBrowserSessions.id });
      if (failed) await completePendingBrowserTerminations(tx, sessionId, now);
    });
  }

  private async stopFailedStart(
    roomId: string,
    sessionId: string,
    supervisorConfiguration: SharedBrowserSupervisorConfiguration,
    supervisorSessionId: string,
  ): Promise<void> {
    await this.markStartStopping(roomId, sessionId).catch(() => undefined);
    if (!await this.stopAfterStartRace(supervisorConfiguration, supervisorSessionId)) return;
    await this.markStartFailed(roomId, sessionId).catch(() => undefined);
  }

  private async markEnded(roomId: string, sessionId: string): Promise<SessionRow | null> {
    return this.database.db.transaction(async (tx) => {
      const [room] = await tx
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .for('update')
        .limit(1);
      if (!room) return null;
      const now = new Date();
      const [ended] = await tx
        .update(sharedBrowserSessions)
        .set({ status: 'ended', endedAt: now, updatedAt: now })
        .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.status, 'stopping')))
        .returning();
      if (ended) await completePendingBrowserTerminations(tx, sessionId, now);
      return ended ?? null;
    });
  }

  private async stopAfterStartRace(
    supervisorConfiguration: SharedBrowserSupervisorConfiguration,
    supervisorSessionId: string,
  ): Promise<boolean> {
    try {
      await this.supervisor.stop(supervisorConfiguration, supervisorSessionId);
      return true;
    } catch {
      // A failed compensating stop never changes the persisted fail-closed state.
      return false;
    }
  }

  private async sessionById(roomId: string, sessionId: string): Promise<SessionRow | null> {
    const [row] = await this.database.db
      .select()
      .from(sharedBrowserSessions)
      .where(and(eq(sharedBrowserSessions.id, sessionId), eq(sharedBrowserSessions.roomId, roomId)))
      .limit(1);
    return row ?? null;
  }
}
