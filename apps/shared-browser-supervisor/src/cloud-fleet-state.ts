import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { open, rename, unlink, type FileHandle } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { CloudFleetConfiguration } from './cloud-fleet-config.js';
import { cloudId } from './cloud-fleet-http.js';
import { acquireLinuxStateFileLock, assertLinuxStateLockIdentity } from './linux-state-file-lock.js';
import { cloudFleetProfileIdentity } from './cloud-fleet-profiles.js';
import { isSharedBrowserCloudProfileId } from '../../../packages/contracts/shared-browser-cloud-profiles.js';

export type CloudAllocation = {
  allocationId: string; name: string; vmId: string | null; expiresAt: number;
  status: 'reserved' | 'active' | 'deleting'; deleteAttemptAt: number | null;
  profileId?: string; profileIdentity?: string;
};
type FleetState = { version: 1; identity: string; allocations: CloudAllocation[] };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export function cloudAllocationName(fleetId: string, allocationId: string): string {
  if (!UUID.test(allocationId)) throw new Error('Invalid cloud allocation identifier.');
  return 'watch-sb-' + fleetId + '-' + allocationId.replaceAll('-', '');
}
function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
function readState(value: unknown, config: CloudFleetConfiguration): FleetState {
  const identity = JSON.stringify([config.provider, config.region, config.fleetId, config.project]);
  if (typeof value !== 'object' || value === null || !('version' in value) || value.version !== 1 ||
      !('identity' in value) || value.identity !== identity || !('allocations' in value) ||
      !Array.isArray(value.allocations) || value.allocations.length > 8) throw new Error('Cloud fleet state is invalid.');
  const ids = new Set<string>();
  const vmIds = new Set<string>();
  for (const row of value.allocations) {
    if (typeof row !== 'object' || row === null || typeof row.allocationId !== 'string' || !UUID.test(row.allocationId) ||
        row.name !== cloudAllocationName(config.fleetId, row.allocationId) || ids.has(row.allocationId) ||
        !Number.isSafeInteger(row.expiresAt) || row.expiresAt < 1 || !['reserved', 'active', 'deleting'].includes(row.status) ||
        (row.vmId !== null && (typeof row.vmId !== 'string' || cloudId(row.vmId) !== row.vmId || vmIds.has(row.vmId))) ||
        (row.status === 'active' && row.vmId === null) ||
        (row.deleteAttemptAt !== null && (!Number.isSafeInteger(row.deleteAttemptAt) || row.deleteAttemptAt < 1))) {
      throw new Error('Cloud fleet state is invalid.');
    }
    // Version 1 allocations without profile fields belong to the original default.
    if (Object.hasOwn(row, 'profileId') !== Object.hasOwn(row, 'profileIdentity') ||
        (Object.hasOwn(row, 'profileId') && (!isSharedBrowserCloudProfileId(row.profileId) ||
          row.profileIdentity !== cloudFleetProfileIdentity(config, row.profileId)))) {
      throw new Error('Cloud fleet allocation profile changed. Restore its original configuration before recovery.');
    }
    ids.add(row.allocationId);
    if (row.vmId !== null) vmIds.add(row.vmId);
  }
  return value as FleetState;
}

/** Single-process Linux store. Hold the kernel lock for the entire fleet lifetime. */
export class CloudFleetStateStore {
  private failed = false;
  private constructor(private readonly config: CloudFleetConfiguration, private readonly lock: FileHandle, private readonly state: FleetState) {}
  static async open(config: CloudFleetConfiguration): Promise<CloudFleetStateStore> {
    if (process.platform !== 'linux') throw new Error('Cloud fleet state requires Linux file locking.');
    const lock = await acquireLinuxStateFileLock(config.stateFile + '.lock');
    try {
      let state: FleetState;
      try {
        const file = await open(config.stateFile, constants.O_RDONLY | constants.O_NOFOLLOW);
        try {
          const stat = await file.stat();
          if (!stat.isFile() || stat.size > 64 * 1024 || (stat.mode & 0o077) !== 0) throw new Error('Cloud fleet state is not private.');
          state = readState(JSON.parse(await file.readFile('utf8')) as unknown, config);
        } finally { await file.close(); }
      } catch (error) {
        if (!hasCode(error, 'ENOENT')) throw error;
        state = { version: 1, identity: JSON.stringify([config.provider, config.region, config.fleetId, config.project]), allocations: [] };
      }
      return new CloudFleetStateStore(config, lock, state);
    } catch (error) { await lock.close(); throw error; }
  }
  allocations(): CloudAllocation[] {
    if (this.failed) throw new Error('Cloud fleet state is unavailable.');
    return this.state.allocations.map((row) => ({ ...row }));
  }
  async save(allocations: CloudAllocation[]): Promise<void> {
    if (this.failed) throw new Error('Cloud fleet state is unavailable.');
    const next = readState({ ...this.state, allocations }, this.config);
    await assertLinuxStateLockIdentity(this.lock, this.config.stateFile + '.lock');
    const temporary = this.config.stateFile + '.' + randomUUID() + '.tmp';
    const file = await open(temporary, 'wx', 0o600);
    try {
      try { await file.writeFile(JSON.stringify(next)); await file.sync(); } finally { await file.close(); }
      await rename(temporary, this.config.stateFile);
      const directory = await open(dirname(this.config.stateFile), 'r');
      try { await directory.sync(); } finally { await directory.close(); }
      this.state.allocations = next.allocations.map((row) => ({ ...row }));
    } catch (error) { this.failed = true; await unlink(temporary).catch(() => undefined); throw error; }
  }
  async close(): Promise<void> { await this.lock.close(); }
}
