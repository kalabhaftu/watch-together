import { spawnSync } from 'node:child_process';
import { constants } from 'node:fs';
import { lstat, open, type FileHandle } from 'node:fs/promises';

// This file remains on disk. Linux releases the kernel lock when the owning
// descriptor closes, including when the supervisor crashes. The marker prevents
// older supervisors using exclusive file creation from starting concurrently.
const MARKER = Buffer.from('watch-supervisor-flock-v1\n', 'ascii');

function lockError(): Error {
  return new Error('Shared browser supervisor state lock is unavailable.');
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

export async function assertLinuxStateLockIdentity(handle: FileHandle, path: string): Promise<void> {
  const [descriptor, entry] = await Promise.all([handle.stat(), lstat(path)]);
  if (!descriptor.isFile() || !entry.isFile() || descriptor.nlink !== 1 ||
    descriptor.dev !== entry.dev || descriptor.ino !== entry.ino) throw lockError();
}

export async function acquireLinuxStateFileLock(path: string): Promise<FileHandle> {
  let handle: FileHandle;
  let created = false;
  try {
    handle = await open(path, 'wx+', 0o600);
    created = true;
  } catch (error) {
    if (!hasCode(error, 'EEXIST')) throw lockError();
    // Never follow a substituted symlink or remove an existing legacy lock.
    handle = await open(path, constants.O_RDWR | constants.O_NOFOLLOW);
  }

  try {
    await assertLinuxStateLockIdentity(handle, path);
    // Linux requires util-linux flock at /usr/bin/flock. Descriptor 3 is a
    // duplicate of this open file description, so the lock survives the helper.
    const result = spawnSync('/usr/bin/flock', ['-n', '3'], {
      stdio: ['ignore', 'ignore', 'ignore', handle.fd],
      timeout: 5_000,
    });
    if (result.error || result.status !== 0) throw lockError();
    await assertLinuxStateLockIdentity(handle, path);
    if (created) {
      const { bytesWritten } = await handle.write(MARKER, 0, MARKER.length, 0);
      if (bytesWritten !== MARKER.length) throw lockError();
      await handle.sync();
    } else {
      // Legacy PID files, empty files and unknown formats require an operator
      // to stop the old service and remove the old lock before migration.
      const stat = await handle.stat();
      if (stat.size !== MARKER.length) throw lockError();
      const marker = Buffer.alloc(MARKER.length);
      const { bytesRead } = await handle.read(marker, 0, marker.length, 0);
      if (bytesRead !== MARKER.length || !marker.equals(MARKER)) throw lockError();
    }
    await handle.chmod(0o600);
    await assertLinuxStateLockIdentity(handle, path);
    return handle;
  } catch (error) {
    await handle.close().catch(() => undefined);
    // Never unlink here. A competing process may already have opened the inode.
    throw error;
  }
}
