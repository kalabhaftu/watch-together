import { randomUUID } from 'node:crypto';
import { chmod, lstat, mkdir, open, readFile, rename, unlink, type FileHandle } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';
import {
  isSharedBrowserIsoTimestamp, isSharedBrowserScreenPreset, isSharedBrowserUuid,
} from '../../../packages/contracts/shared-browser.js';
import type { SupervisorSessionRecord, SupervisorSessionStore, SupervisorSessionStatus } from './model.js';
import { readSharedBrowserRemoteEndpoint } from '../../../packages/contracts/shared-browser-remote.js';
import { isSharedBrowserCloudProfileId } from '../../../packages/contracts/shared-browser-cloud-profiles.js';
import { acquireLinuxStateFileLock, assertLinuxStateLockIdentity } from './linux-state-file-lock.js';

const STATE_VERSION = 1;
const MAX_STATE_BYTES = 64 * 1024 * 1024;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/u;
const CONTAINER_ID_PATTERN = /^[0-9a-f]{64}$/u;
const STATUS_SET: ReadonlySet<string> = new Set([
  'starting',
  'running',
  'stopping',
  'stopped',
  'failed',
]);
const RECORD_KEYS = [
  'sessionId',
  'roomId',
  'expiresAt',
  'revision',
  'controllerUserId',
  'status',
  'nekoAdminToken',
  'containerId',
  'createdAt',
  'updatedAt',
] as const;

type StateFile = { version: typeof STATE_VERSION; sessions: SupervisorSessionRecord[] };

function stateError(): Error {
  return new Error('Shared browser supervisor state is unavailable.');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function isCanonicalTimestamp(value: unknown): value is string {
  return isSharedBrowserIsoTimestamp(value) && new Date(value).toISOString() === value;
}

function isCanonicalAdminToken(value: unknown): value is string {
  if (typeof value !== 'string' || !TOKEN_PATTERN.test(value)) return false;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.byteLength === 32 && decoded.toString('base64url') === value;
}

function readSessionRecord(value: unknown): SupervisorSessionRecord | null {
  if (!isRecord(value)) return null;
  const hasRemote = Object.hasOwn(value, 'remote');
  const hasKind = Object.hasOwn(value, 'workerKind');
  const hasProfile = Object.hasOwn(value, 'cloudProfileId');
  const keys = [...RECORD_KEYS, ...(hasRemote ? ['remote'] : []), ...(hasKind ? ['workerKind'] : []),
    ...(hasProfile ? ['cloudProfileId'] : [])];
  const hasScreen = hasExactKeys(value, [...keys, 'screen']);
  if (!hasScreen && !hasExactKeys(value, keys)) return null;
  const remote = hasRemote && value.remote !== null ? readSharedBrowserRemoteEndpoint(value.remote) : null;
  if (hasRemote && value.remote !== null && !remote) return null;
  const workerKind = hasKind ? value.workerKind : 'local';
  if (workerKind !== 'local' && workerKind !== 'cloud') return null;
  const cloudProfileId = hasProfile ? value.cloudProfileId : null;
  if (cloudProfileId !== null && (workerKind !== 'cloud' || !isSharedBrowserCloudProfileId(cloudProfileId))) return null;
  // Older state files did not record the configured screen. Resolve it during reconciliation.
  const screen = hasScreen ? value.screen : null;
  if (screen !== null && !isSharedBrowserScreenPreset(screen)) return null;

  const {
    sessionId,
    roomId,
    expiresAt,
    revision,
    controllerUserId,
    status,
    nekoAdminToken,
    containerId,
    createdAt,
    updatedAt,
  } = value;

  if (
    (workerKind === 'local' && remote !== null) ||
    (workerKind === 'cloud' && status === 'running' && remote === null) ||
    !isSharedBrowserUuid(sessionId) ||
    (roomId !== null && !isSharedBrowserUuid(roomId)) ||
    (expiresAt !== null && !isCanonicalTimestamp(expiresAt)) ||
    ((roomId === null) !== (expiresAt === null)) ||
    (roomId === null && screen !== null) ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (controllerUserId !== null && !isSharedBrowserUuid(controllerUserId)) ||
    typeof status !== 'string' || !STATUS_SET.has(status) ||
    (nekoAdminToken !== null && !isCanonicalAdminToken(nekoAdminToken)) ||
    (containerId !== null && (typeof containerId !== 'string' || !CONTAINER_ID_PATTERN.test(containerId))) ||
    !isCanonicalTimestamp(createdAt) ||
    !isCanonicalTimestamp(updatedAt)
  ) return null;

  const typedStatus = status as SupervisorSessionStatus;
  if (
    (remote !== null && (containerId === null || typedStatus === 'stopped' || typedStatus === 'failed')) ||
    (typedStatus === 'starting' && (roomId === null || expiresAt === null || nekoAdminToken === null || revision < 1)) ||
    (typedStatus === 'running' && (
      roomId === null || expiresAt === null || nekoAdminToken === null || containerId === null || revision < 1
    )) ||
    (typedStatus === 'stopping' && (
      (roomId === null && revision !== 0) ||
      (roomId !== null && (expiresAt === null || revision < 1))
    )) ||
    (typedStatus === 'stopped' && (nekoAdminToken !== null || containerId !== null)) ||
    // An unknown-session stop persists a tombstone before cleaning Docker resources.
    // Revision zero is reserved for that null-identity record, including while stopping.
    (revision === 0 && (
      (typedStatus !== 'stopping' && typedStatus !== 'stopped' && typedStatus !== 'failed') ||
      roomId !== null || expiresAt !== null || controllerUserId !== null || nekoAdminToken !== null || containerId !== null
    )) ||
    (roomId === null && revision !== 0)
  ) return null;

  return {
    sessionId: sessionId.toLowerCase(),
    roomId: typeof roomId === 'string' ? roomId.toLowerCase() : null,
    expiresAt,
    screen,
    revision,
    controllerUserId: typeof controllerUserId === 'string' ? controllerUserId.toLowerCase() : null,
    status: typedStatus,
    nekoAdminToken,
    containerId,
    remote,
    workerKind,
    cloudProfileId,
    createdAt,
    updatedAt,
  };
}

function parseState(text: string): Map<string, SupervisorSessionRecord> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw stateError();
  }

  if (!isRecord(parsed) || !hasExactKeys(parsed, ['version', 'sessions']) || parsed.version !== STATE_VERSION) {
    throw stateError();
  }
  if (!Array.isArray(parsed.sessions)) throw stateError();

  const sessions = new Map<string, SupervisorSessionRecord>();
  for (const value of parsed.sessions) {
    const record = readSessionRecord(value);
    if (!record || sessions.has(record.sessionId)) throw stateError();
    sessions.set(record.sessionId, record);
  }
  return sessions;
}

function copyRecord(record: SupervisorSessionRecord): SupervisorSessionRecord {
  return { ...record };
}

function normalizeRecord(value: SupervisorSessionRecord): SupervisorSessionRecord {
  const record = readSessionRecord(value);
  if (!record) throw stateError();
  return record;
}

function isErrno(value: unknown, code: string): boolean {
  return isRecord(value) && value.code === code;
}

/**
 * Durable state for a single supervisor process. Keep this directory private to the
 * supervisor service account; Neko control credentials are persisted in this file.
 */
export class JsonSupervisorSessionStore implements SupervisorSessionStore {
  private readonly directory: string;
  private readonly statePath: string;
  private readonly lockPath: string;
  private lockHandle: FileHandle | null = null;
  private records = new Map<string, SupervisorSessionRecord>();
  private readonly sessionLocks = new Map<string, Promise<void>>();
  private writeTail: Promise<void> = Promise.resolve();
  private initialized = false;

  constructor(stateFilePath: string) {
    if (typeof stateFilePath !== 'string' || !stateFilePath || !isAbsolute(stateFilePath)) throw stateError();
    this.statePath = resolve(stateFilePath);
    this.directory = dirname(this.statePath);
    this.lockPath = `${this.statePath}.lock`;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    try {
      await mkdir(this.directory, { recursive: true, mode: 0o700 });
      const directoryStat = await lstat(this.directory);
      if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) throw stateError();
      if (process.platform !== 'win32') await chmod(this.directory, 0o700);
      await this.acquireProcessLock();

      try {
        const stateStat = await lstat(this.statePath);
        if (!stateStat.isFile() || stateStat.isSymbolicLink() || stateStat.size > MAX_STATE_BYTES) throw stateError();
        if (process.platform !== 'win32') await chmod(this.statePath, 0o600);
        this.records = parseState(await readFile(this.statePath, 'utf8'));
      } catch (error) {
        if (!isErrno(error, 'ENOENT')) throw error;
        this.records = new Map();
        await this.persist(this.records);
      }
      this.initialized = true;
    } catch {
      await this.close();
      throw stateError();
    }
  }

  async get(sessionId: string): Promise<SupervisorSessionRecord | null> {
    this.assertInitialized();
    await this.assertLinuxLockIdentity();
    if (!isSharedBrowserUuid(sessionId)) return null;
    await this.writeTail;
    const record = this.records.get(sessionId.toLowerCase());
    return record ? copyRecord(record) : null;
  }

  async list(): Promise<SupervisorSessionRecord[]> {
    this.assertInitialized();
    await this.assertLinuxLockIdentity();
    await this.writeTail;
    return [...this.records.values()]
      .sort((left, right) => left.sessionId.localeCompare(right.sessionId))
      .map(copyRecord);
  }

  async put(value: SupervisorSessionRecord): Promise<void> {
    this.assertInitialized();
    const record = normalizeRecord(value);
    const write = this.writeTail.then(async () => {
      const next = new Map(this.records);
      next.set(record.sessionId, copyRecord(record));
      await this.persist(next);
      this.records = next;
    });
    this.writeTail = write.catch(() => undefined);
    await write;
  }

  async pruneTerminal(updatedBefore: number): Promise<void> {
    this.assertInitialized();
    if (!Number.isSafeInteger(updatedBefore) || updatedBefore <= 0) throw stateError();
    const write = this.writeTail.then(async () => {
      const next = new Map(this.records);
      for (const [id, record] of next) {
        if (
          (record.status === 'stopped' || record.status === 'failed') &&
          record.containerId === null && record.nekoAdminToken === null &&
          Date.parse(record.updatedAt) < updatedBefore
        ) next.delete(id);
      }
      if (next.size === this.records.size) return;
      await this.persist(next);
      this.records = next;
    });
    this.writeTail = write.catch(() => undefined);
    await write;
  }

  async withSessionLock<T>(sessionId: string, operation: () => Promise<T>): Promise<T> {
    this.assertInitialized();
    if (!isSharedBrowserUuid(sessionId)) throw stateError();
    const key = sessionId.toLowerCase();
    const predecessor = this.sessionLocks.get(key) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolveGate) => {
      release = resolveGate;
    });
    const tail = predecessor.then(() => gate);
    this.sessionLocks.set(key, tail);
    await predecessor;
    try {
      return await operation();
    } finally {
      release();
      if (this.sessionLocks.get(key) === tail) this.sessionLocks.delete(key);
    }
  }

  async close(): Promise<void> {
    const handle = this.lockHandle;
    if (!handle) return;
    this.lockHandle = null;
    this.initialized = false;
    await handle.close().catch(() => undefined);
    // Linux keeps the marker inode in place. Closing the descriptor releases
    // the kernel lock without allowing a second process to lock another inode.
    if (process.platform === 'linux') return;
    try {
      const ownerPid = Number((await readFile(this.lockPath, 'utf8')).trim());
      if (ownerPid === process.pid) await unlink(this.lockPath);
    } catch {
      // A missing or replaced lock file does not require recovery here.
    }
  }

  private assertInitialized(): void {
    if (!this.initialized) throw stateError();
  }

  private async assertLinuxLockIdentity(): Promise<void> {
    if (process.platform !== 'linux') return;
    if (!this.lockHandle) throw stateError();
    await assertLinuxStateLockIdentity(this.lockHandle, this.lockPath);
  }

  private async acquireProcessLock(): Promise<void> {
    if (process.platform === 'linux') {
      this.lockHandle = await acquireLinuxStateFileLock(this.lockPath);
      return;
    }
    try {
      const handle = await open(this.lockPath, 'wx', 0o600);
      try {
        await handle.writeFile(`${process.pid}\n`, 'utf8');
        await handle.sync();
        this.lockHandle = handle;
        if (process.platform !== 'win32') await chmod(this.lockPath, 0o600);
      } catch (error) {
        await handle.close().catch(() => undefined);
        await unlink(this.lockPath).catch(() => undefined);
        throw error;
      }
    } catch (error) {
      // A leftover lock may be stale, but removing it automatically can race two
      // simultaneous restarts. Recovery requires an operator to verify the PID
      // is gone before deleting the lock file.
      if (isErrno(error, 'EEXIST')) throw stateError();
      throw error;
    }
  }

  private async persist(records: Map<string, SupervisorSessionRecord>): Promise<void> {
    await this.assertLinuxLockIdentity();
    const contents = `${JSON.stringify({
      version: STATE_VERSION,
      sessions: [...records.values()]
        .sort((left, right) => left.sessionId.localeCompare(right.sessionId)),
    } satisfies StateFile, null, 2)}\n`;
    if (Buffer.byteLength(contents, 'utf8') > MAX_STATE_BYTES) throw stateError();

    const temporaryPath = `${this.statePath}.${process.pid}.${randomUUID()}.tmp`;
    let temporaryCreated = false;
    try {
      const file = await open(temporaryPath, 'wx', 0o600);
      temporaryCreated = true;
      try {
        await file.writeFile(contents, 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      if (process.platform !== 'win32') await chmod(temporaryPath, 0o600);
      await rename(temporaryPath, this.statePath);
      temporaryCreated = false;
      if (process.platform !== 'win32') await chmod(this.statePath, 0o600);
      if (process.platform !== 'win32') {
        const directory = await open(this.directory, 'r');
        try {
          await directory.sync();
        } finally {
          await directory.close();
        }
      }
    } catch {
      if (temporaryCreated) await unlink(temporaryPath).catch(() => undefined);
      throw stateError();
    }
  }
}
