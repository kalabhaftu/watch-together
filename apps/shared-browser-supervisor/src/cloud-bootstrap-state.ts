import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { acquireLinuxStateFileLock, assertLinuxStateLockIdentity } from './linux-state-file-lock.js';
import { assertBootstrapDirectory, readBootstrapPrivateFile } from './cloud-bootstrap-files.js';
import { readRemoteWorkerScope, remoteFingerprint, type RemoteWorkerScope } from './remote-worker-protocol.js';
import { privateBootstrapIp } from './cloud-bootstrap-network.js';

export type BootstrapRecord = {
  scope: RemoteWorkerScope; tokenHash: string; tokenExpiresAt: number; privateIp: string | null; fingerprint: string | null;
};

function missing(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT';
}

function readRecord(value: unknown): BootstrapRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid cloud bootstrap state.');
  const row = value as Record<string, unknown>;
  const scope = readRemoteWorkerScope(row.scope);
  if (!scope || typeof row.tokenHash !== 'string' || !/^[0-9a-f]{64}$/u.test(row.tokenHash) ||
      !Number.isSafeInteger(row.tokenExpiresAt) || Number(row.tokenExpiresAt) < 1 ||
      (row.privateIp !== null && !privateBootstrapIp(row.privateIp)) ||
      (row.fingerprint !== null && (!remoteFingerprint(row.fingerprint) || !row.privateIp))) throw new Error('Invalid cloud bootstrap state.');
  return { scope, tokenHash: row.tokenHash, tokenExpiresAt: Number(row.tokenExpiresAt), privateIp: row.privateIp as string | null,
    fingerprint: row.fingerprint === null ? null : remoteFingerprint(row.fingerprint) };
}

/** The lock is held for the lifetime of the listener. A crash preserves pending enrollments. */
export class CloudBootstrapState {
  private tail: Promise<unknown> = Promise.resolve();
  private closed = false;
  private constructor(private readonly directory: string, private readonly lock: Awaited<ReturnType<typeof acquireLinuxStateFileLock>>,
    private records: BootstrapRecord[]) {}

  static async open(directory: string): Promise<CloudBootstrapState> {
    await assertBootstrapDirectory(directory);
    const lock = await acquireLinuxStateFileLock(join(directory, 'enrollment.lock'));
    try {
      let rows: BootstrapRecord[] = [];
      try {
        const raw: unknown = JSON.parse((await readBootstrapPrivateFile(join(directory, 'enrollment.json'), 65_536)).toString('utf8'));
        if (!Array.isArray(raw) || raw.length > 8) throw new Error('Invalid cloud bootstrap state.');
        rows = raw.map(readRecord);
        if (new Set(rows.map((row) => row.scope.sessionId)).size !== rows.length) throw new Error('Invalid cloud bootstrap state.');
      } catch (error) { if (!missing(error)) throw error; }
      return new CloudBootstrapState(directory, lock, rows);
    } catch (error) { await lock.close(); throw error; }
  }

  update<T>(operation: (rows: BootstrapRecord[]) => Promise<{ rows: BootstrapRecord[]; result: T }>): Promise<T> {
    const next = this.tail.then(async () => {
      if (this.closed) throw new Error('Cloud bootstrap state is closed.');
      await assertLinuxStateLockIdentity(this.lock, join(this.directory, 'enrollment.lock'));
      const { rows, result } = await operation(structuredClone(this.records));
      if (rows.length > 8) throw new Error('Cloud bootstrap capacity is exhausted.');
      const temporary = join(this.directory, '.enrollment-' + randomBytes(12).toString('hex'));
      const file = await open(temporary, 'wx', 0o600);
      try { await file.writeFile(JSON.stringify(rows), 'utf8'); await file.sync(); } finally { await file.close(); }
      try {
        await rename(temporary, join(this.directory, 'enrollment.json'));
        const dir = await open(this.directory, constants.O_RDONLY);
        try { await dir.sync(); } finally { await dir.close(); }
      } catch (error) { await unlink(temporary).catch(() => undefined); throw error; }
      this.records = rows;
      return result;
    });
    this.tail = next.catch(() => undefined);
    return next;
  }

  async read(): Promise<BootstrapRecord[]> { await this.tail; return structuredClone(this.records); }
  async close(): Promise<void> { await this.tail; this.closed = true; await this.lock.close(); }
}
