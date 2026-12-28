import { randomBytes } from 'node:crypto';
import {
  isSharedBrowserScreenPreset, isSharedBrowserScreenWithinLimit, isSharedBrowserUuid,
  type SharedBrowserScreenPreset,
} from '../../../packages/contracts/shared-browser.js';
import {
  readSharedBrowserSupervisorControllerRequest,
  readSharedBrowserSupervisorStartRequest,
  type SharedBrowserSupervisorControllerRequest,
  type SharedBrowserSupervisorStartRequest,
} from '../../../packages/contracts/shared-browser-supervisor.js';
import type {
  SupervisorSessionRecord,
  SupervisorSessionStore,
  SupervisorWorkerReference,
  SupervisorWorkerRuntime,
  SupervisorWorkerStart,
} from './model.js';
import { logWorkerStartFailure, WorkerCapacityError } from './worker-start-error.js';
import { logWorkerHealthFailure } from './worker-health-error.js';

const MAX_SESSION_LIFETIME_MS = 24 * 60 * 60 * 1_000;
const MAX_LEASE_LIFETIME_MS = 30_000;
const TERMINAL_RETENTION_MS = 24 * 60 * 60 * 1_000;
const PRUNE_INTERVAL_MS = 60 * 60 * 1_000;
const PRUNE_RETRY_MS = 60 * 1_000;
const ADMIN_TOKEN_PATTERN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/u;

export class SupervisorSessionError extends Error {
  constructor(readonly status: 404 | 409 | 503) {
    super(status === 404 ? 'Supervisor session not found.' : status === 409 ? 'Supervisor session state conflicts.' : 'Supervisor is unavailable.');
    this.name = 'SupervisorSessionError';
  }
}

export class SupervisorCapacityError extends SupervisorSessionError {
  constructor() {
    super(503);
    this.name = 'SupervisorCapacityError';
  }
}

function unavailable(): SupervisorSessionError {
  return new SupervisorSessionError(503);
}

function conflict(): SupervisorSessionError {
  return new SupervisorSessionError(409);
}

function notFound(): SupervisorSessionError {
  return new SupervisorSessionError(404);
}

function nowIso(): string {
  return new Date().toISOString();
}

function isSessionAdminToken(value: unknown): value is string {
  if (typeof value !== 'string' || !ADMIN_TOKEN_PATTERN.test(value)) return false;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.byteLength === 32 && bytes.toString('base64url') === value;
}

function copyRecord(record: SupervisorSessionRecord): SupervisorSessionRecord {
  return { ...record };
}

function makeRecord(input: SharedBrowserSupervisorStartRequest, adminToken: string, screen: SharedBrowserScreenPreset): SupervisorSessionRecord {
  const now = nowIso();
  return {
    sessionId: input.sessionId,
    roomId: input.roomId,
    expiresAt: input.expiresAt,
    screen,
    revision: 1,
    controllerUserId: null,
    status: 'starting',
    nekoAdminToken: adminToken,
    containerId: null,
    createdAt: now,
    updatedAt: now,
  };
}

function workerStartFor(record: SupervisorSessionRecord, maximumScreen: SharedBrowserScreenPreset): SupervisorWorkerStart {
  const screen = record.screen ?? maximumScreen;
  if (
    !record.roomId || !record.expiresAt || !isSessionAdminToken(record.nekoAdminToken) ||
    record.status === 'stopped' || record.status === 'failed' || !isSharedBrowserScreenWithinLimit(screen, maximumScreen)
  ) throw unavailable();
  return {
    sessionId: record.sessionId,
    roomId: record.roomId,
    expiresAt: record.expiresAt,
    screen,
    nekoAdminToken: record.nekoAdminToken,
  };
}

function withStatus(
  record: SupervisorSessionRecord,
  status: SupervisorSessionRecord['status'],
  values: Partial<SupervisorSessionRecord> = {},
): SupervisorSessionRecord {
  return { ...record, ...values, status, updatedAt: nowIso() };
}

export class SupervisorSessionService {
  private capacityTail: Promise<void> = Promise.resolve();
  private nextPruneAt = 0;

  constructor(
    private readonly store: SupervisorSessionStore,
    private readonly workers: SupervisorWorkerRuntime,
    private readonly maxSessions = 1,
    private readonly workerScreen: SharedBrowserScreenPreset = '1280x720@30',
  ) {
    if (!Number.isSafeInteger(maxSessions) || maxSessions < 1 || maxSessions > 8 || !isSharedBrowserScreenPreset(workerScreen)) {
      throw unavailable();
    }
  }

  async start(inputValue: SharedBrowserSupervisorStartRequest): Promise<void> {
    const input = readSharedBrowserSupervisorStartRequest(inputValue);
    if (!input) throw conflict();
    const screen = input.screen ?? this.workerScreen;
    if (!isSharedBrowserScreenWithinLimit(screen, this.workerScreen)) throw conflict();
    const expiry = Date.parse(input.expiresAt);
    const now = Date.now();
    if (expiry <= now || expiry > now + MAX_SESSION_LIFETIME_MS) throw conflict();

    await this.withCapacityLock(() => this.store.withSessionLock(input.sessionId, async () => {
      let record = await this.store.get(input.sessionId);
      if (record) {
        if (record.roomId !== input.roomId || record.expiresAt !== input.expiresAt) throw conflict();
        if ((record.screen ?? this.workerScreen) !== screen) throw conflict();
        if (record.status === 'stopped' || record.status === 'failed' || record.status === 'stopping') throw conflict();
        if (!isSessionAdminToken(record.nekoAdminToken)) throw unavailable();
        if (record.screen === null) {
          record = { ...record, screen };
          await this.store.put(record);
        }
      } else {
        const active = (await this.store.list()).filter((session) =>
          session.status === 'starting' || session.status === 'running' || session.status === 'stopping'
        );
        if (active.length >= this.maxSessions) throw new SupervisorCapacityError();
        record = makeRecord(input, randomBytes(32).toString('base64url'), screen);
        await this.store.put(record);
      }

      let worker: SupervisorWorkerReference | undefined;
      try {
        worker = await this.workers.ensureStarted(workerStartFor(record, this.workerScreen));
        const running = withStatus(record, 'running', { containerId: worker.containerId });
        await this.store.put(running);
      } catch (error) {
        const cleaned = await this.cleanupWorker(record, worker);
        // Only report a full pool after releasing this attempted session's resources.
        if (error instanceof WorkerCapacityError && cleaned) throw new SupervisorCapacityError();
        logWorkerStartFailure(error);
        throw unavailable();
      }
    }));
  }

  async setController(sessionIdValue: string, inputValue: SharedBrowserSupervisorControllerRequest): Promise<void> {
    const sessionId = sessionIdValue.toLowerCase();
    const input = readSharedBrowserSupervisorControllerRequest(inputValue);
    if (!isSharedBrowserUuid(sessionId) || !input) throw conflict();

    await this.store.withSessionLock(sessionId, async () => {
      const record = await this.store.get(sessionId);
      if (!record) throw notFound();
      if (record.status !== 'running' || !record.expiresAt || Date.parse(record.expiresAt) <= Date.now()) {
        throw conflict();
      }
      if (input.revision < record.revision) throw conflict();
      if (input.revision === record.revision) {
        if (record.controllerUserId !== input.controllerUserId) throw conflict();
        return;
      }

      await this.store.put(withStatus(record, 'running', {
        revision: input.revision,
        controllerUserId: input.controllerUserId,
      }));
    });
  }

  async stop(sessionIdValue: string): Promise<void> {
    const sessionId = sessionIdValue.toLowerCase();
    if (!isSharedBrowserUuid(sessionId)) throw conflict();
    await this.store.withSessionLock(sessionId, () => this.stopLocked(sessionId));
  }

  async isRunning(sessionIdValue: string): Promise<boolean> {
    const sessionId = sessionIdValue.toLowerCase();
    if (!isSharedBrowserUuid(sessionId)) throw conflict();
    return this.store.withSessionLock(sessionId, async () => {
      const record = await this.store.get(sessionId);
      // Starting can still succeed. Never report it as a confirmed terminal session.
      if (record?.status === 'starting') throw unavailable();
      return record?.status === 'running' && !!record.containerId && !!record.expiresAt &&
        Date.parse(record.expiresAt) > Date.now();
    });
  }

  async getGatewayLease(sessionIdValue: string): Promise<{
    sessionId: string;
    roomId: string;
    revision: number;
    expiresAt: string;
    leaseExpiresAt: string;
    nekoAdminToken: string;
  } | null> {
    const sessionId = sessionIdValue.toLowerCase();
    if (!isSharedBrowserUuid(sessionId)) return null;

    return this.store.withSessionLock(sessionId, async () => {
      const record = await this.store.get(sessionId);
      if (
        !record || record.status !== 'running' || !record.roomId || !record.expiresAt ||
        !isSessionAdminToken(record.nekoAdminToken) || !record.containerId
      ) return null;

      const expiresAt = Date.parse(record.expiresAt);
      const now = Date.now();
      if (!Number.isFinite(expiresAt) || expiresAt <= now) {
        await this.stopLocked(sessionId);
        return null;
      }

      try {
        if (!await this.workers.isRunning({ containerId: record.containerId }, workerStartFor(record, this.workerScreen))) {
          logWorkerHealthFailure(undefined);
          await this.cleanupWorker(record, { containerId: record.containerId });
          return null;
        }
      } catch (error) {
        logWorkerHealthFailure(error);
        return null;
      }

      return {
        sessionId: record.sessionId,
        roomId: record.roomId,
        revision: record.revision,
        expiresAt: record.expiresAt,
        leaseExpiresAt: new Date(Math.min(expiresAt, now + MAX_LEASE_LIFETIME_MS)).toISOString(),
        nekoAdminToken: record.nekoAdminToken,
      };
    });
  }

  async reconcile(): Promise<void> {
    const now = Date.now();
    if (now >= this.nextPruneAt) {
      try {
        await this.store.pruneTerminal(now - TERMINAL_RETENTION_MS);
        this.nextPruneAt = now + PRUNE_INTERVAL_MS;
      } catch {
        this.nextPruneAt = now + PRUNE_RETRY_MS;
        console.warn(JSON.stringify({ event: 'shared_browser_terminal_prune_failed' }));
      }
    }
    const records = await this.store.list();
    for (const snapshot of records) {
      // Terminal records without a worker need no reconciliation or session lock.
      if (snapshot.status === 'stopped' || (snapshot.status === 'failed' && !snapshot.containerId)) continue;
      try {
        await this.store.withSessionLock(snapshot.sessionId, async () => {
          let current = await this.store.get(snapshot.sessionId);
          if (!current || current.status === 'stopped') return;
          if (current.status === 'failed') {
            if (current.containerId) await this.cleanupWorker(current, { containerId: current.containerId });
            return;
          }
          if (current.status === 'stopping') {
            await this.stopLocked(current.sessionId);
            return;
          }
          if (!current.expiresAt || Date.parse(current.expiresAt) <= Date.now()) {
            await this.stopLocked(current.sessionId);
            return;
          }
          if (current.screen === null) {
            current = { ...current, screen: this.workerScreen };
            await this.store.put(current);
          }
          let workerRunning = false;
          if (current.containerId) {
            try {
              workerRunning = await this.workers.isRunning({ containerId: current.containerId }, workerStartFor(current, this.workerScreen));
              if (!workerRunning) logWorkerHealthFailure(undefined);
            } catch (error) {
              // Validation can throw on network drift or an unavailable Docker daemon.
              // Revoke the lease before attempting the runtime's identity-checked stop.
              logWorkerHealthFailure(error);
              workerRunning = false;
            }
          }
          if (!workerRunning) {
            await this.store.put(withStatus(current, 'stopping', { nekoAdminToken: null }));
            await this.cleanupWorker(current, current.containerId ? { containerId: current.containerId } : undefined);
            return;
          }
          if (current.status === 'starting') {
            await this.store.put(withStatus(current, 'running'));
          }
        });
      } catch {
        // Keep reconciling other sessions; the next interval retries this record.
      }
    }
  }

  private async stopLocked(sessionId: string): Promise<void> {
    const current = await this.store.get(sessionId);
    if (current?.status === 'stopped') return;
    if (!current) {
      const now = nowIso();
      const stopping: SupervisorSessionRecord = {
        sessionId,
        roomId: null,
        expiresAt: null,
        screen: null,
        revision: 0,
        controllerUserId: null,
        status: 'stopping',
        nekoAdminToken: null,
        containerId: null,
        createdAt: now,
        updatedAt: now,
      };
      await this.store.put(stopping);
      await this.workers.stop(sessionId);
      await this.store.put(withStatus(stopping, 'stopped'));
      return;
    }

    const stopping = withStatus(current, 'stopping', { nekoAdminToken: null });
    await this.store.put(stopping);
    await this.workers.stop(sessionId, current.containerId ? { containerId: current.containerId } : undefined);
    await this.store.put(withStatus(stopping, 'stopped', { containerId: null }));
  }

  private async cleanupWorker(
    record: SupervisorSessionRecord,
    reference?: SupervisorWorkerReference,
  ): Promise<boolean> {
    const worker = reference ?? (record.containerId ? { containerId: record.containerId } : undefined);
    const stopping = withStatus(record, 'stopping', {
      nekoAdminToken: null,
      ...(worker ? { containerId: worker.containerId } : {}),
    });
    try {
      await this.workers.stop(record.sessionId, worker);
      await this.store.put(withStatus(record, 'failed', { nekoAdminToken: null, containerId: null }));
      return true;
    } catch {
      // Keep the slot reserved until Docker confirms removal on a later pass.
      await this.store.put(stopping);
      return false;
    }
  }

  private async withCapacityLock<T>(operation: () => Promise<T>): Promise<T> {
    const predecessor = this.capacityTail;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolveGate) => {
      release = resolveGate;
    });
    this.capacityTail = predecessor.then(() => gate);
    await predecessor;
    try {
      return await operation();
    } finally {
      release();
    }
  }
}
