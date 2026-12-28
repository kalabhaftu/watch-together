import { constants } from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';
import { dirname } from 'node:path';
import { acquireLinuxStateFileLock, assertLinuxStateLockIdentity } from './linux-state-file-lock.js';

function hasCode(error: unknown, code: string): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === code;
}

// A durable, one-way revocation marker survives crashes and prevents reuse.
export class RemoteWorkerRevocationState {
  private constructor(private readonly path: string, private readonly sessionId: string,
    private readonly lock: FileHandle) {}

  static async open(path: string, sessionId: string): Promise<RemoteWorkerRevocationState> {
    const lock = await acquireLinuxStateFileLock(path + '.lock');
    const state = new RemoteWorkerRevocationState(path, sessionId, lock);
    try {
      await state.revoked();
      return state;
    } catch (error) {
      await lock.close();
      throw error;
    }
  }

  async revoked(): Promise<boolean> {
    await assertLinuxStateLockIdentity(this.lock, this.path + '.lock');
    let handle: FileHandle;
    try {
      handle = await open(this.path, constants.O_RDONLY | constants.O_NOFOLLOW);
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return false;
      throw error;
    }
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 || stat.size !== this.sessionId.length ||
          await handle.readFile('utf8') !== this.sessionId) throw new Error('Remote worker state is invalid.');
      return true;
    } finally {
      await handle.close();
    }
  }

  async revoke(): Promise<void> {
    if (await this.revoked()) return;
    const handle = await open(this.path, 'wx', 0o600);
    try {
      await handle.writeFile(this.sessionId, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    const directory = await open(dirname(this.path), constants.O_RDONLY);
    try { await directory.sync(); } finally { await directory.close(); }
  }

  async close(): Promise<void> { await this.lock.close(); }
}
