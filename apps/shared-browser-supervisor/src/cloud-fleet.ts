import type { CloudFleetConfiguration } from './cloud-fleet-config.js';
import { createCloudFleetProvider, type CloudFleetProvider, type CloudFleetVm } from './cloud-fleet-provider.js';
import { cloudAllocationName, CloudFleetStateStore, type CloudAllocation } from './cloud-fleet-state.js';
import { cloudFleetProfile, cloudFleetProfileConfiguration, cloudFleetProfileIdentity } from './cloud-fleet-profiles.js';
import type { SharedBrowserCloudProfilesResponse } from '../../../packages/contracts/shared-browser-cloud-profiles.js';

const MIN_LEASE_MS = 60_000;
const MAX_LEASE_MS = 24 * 60 * 60_000;
const DELETE_RETRY_MS = 60_000;

/**
 * Private control-plane primitive. A VM allocation does not establish a trusted
 * browser connection. Callers must separately authenticate a remote worker.
 * All operations are serialized and reservations are persisted before cloud writes.
 */
export class SharedBrowserCloudFleet {
  private tail: Promise<void> = Promise.resolve();
  private closed = false;
  private constructor(
    private readonly config: CloudFleetConfiguration,
    private readonly state: CloudFleetStateStore,
    private readonly providers: ReadonlyMap<string, CloudFleetProvider>,
  ) {}
  static async open(config: CloudFleetConfiguration): Promise<SharedBrowserCloudFleet> {
    const state = await CloudFleetStateStore.open(config);
    return new SharedBrowserCloudFleet(config, state, new Map(config.profiles.map((profile) =>
      [profile.id, createCloudFleetProvider(cloudFleetProfileConfiguration(config, profile.id))])));
  }
  publicProfiles(): SharedBrowserCloudProfilesResponse {
    return { profiles: this.config.profiles.map(({ id, label }) => ({ id, label })) };
  }
  hasProfile(id: string): boolean { return this.providers.has(id); }
  private provider(id = 'default'): CloudFleetProvider {
    const provider = this.providers.get(id);
    if (!provider) throw new Error('Cloud fleet profile is unavailable.');
    return provider;
  }
  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.tail.then(() => {
      if (this.closed) throw new Error('Cloud fleet is closed.');
      return operation();
    });
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }
  /** Reserve one VM per trusted allocation ID. Never retry an ambiguous create. */
  lookup(allocationId: string, profileId = 'default'): Promise<CloudAllocation | null> {
    return this.serialize(async () => {
      cloudAllocationName(this.config.fleetId, allocationId);
      cloudFleetProfile(this.config, profileId);
      const allocation = this.state.allocations().find((row) => row.allocationId === allocationId) ?? null;
      if (allocation && (allocation.profileId ?? 'default') !== profileId) throw new Error('Cloud fleet profile changed.');
      return allocation;
    });
  }

  privateAddress(vm: CloudFleetVm, profileId = 'default'): Promise<string | null> {
    return this.provider(profileId).privateAddress(vm);
  }

  acquire(allocationId: string, leaseMs: number, userData?: string, profileId = 'default'): Promise<CloudFleetVm> {
    return this.serialize(async () => {
      const name = cloudAllocationName(this.config.fleetId, allocationId);
      const provider = this.provider(profileId);
      if (!Number.isSafeInteger(leaseMs) || leaseMs < MIN_LEASE_MS || leaseMs > MAX_LEASE_MS) {
        throw new Error('Cloud fleet lease is outside the supported range.');
      }
      const unmanaged = await this.reconcileLocked();
      if (unmanaged > 0) throw new Error('Cloud fleet has untracked resources. Operator review is required.');
      const allocations = this.state.allocations();
      const existing = allocations.find((row) => row.allocationId === allocationId);
      if (existing) {
        if ((existing.profileId ?? 'default') !== profileId || existing.status !== 'active' || !existing.vmId || existing.expiresAt <= Date.now()) {
          throw new Error('Cloud fleet allocation is pending or unavailable.');
        }
        const vm = { id: existing.vmId, name };
        await provider.ensureStarted?.(vm);
        return vm;
      }
      if (allocations.length >= this.config.maxVms) throw new Error('Cloud fleet capacity is exhausted.');
      const reservation: CloudAllocation = {
        allocationId, name, vmId: null, expiresAt: Date.now() + leaseMs, status: 'reserved', deleteAttemptAt: null,
        profileId, profileIdentity: cloudFleetProfileIdentity(this.config, profileId),
      };
      await this.state.save([...allocations, reservation]);
      // A timeout may still create a VM. Keep the durable reservation and recover
      // by its unique name on the next reconciliation.
      const vm = await provider.create(name, userData);
      await this.state.save([...allocations, { ...reservation, vmId: vm.id, status: 'active' }]);
      await provider.ensureStarted?.(vm);
      return vm;
    });
  }
  release(allocationId: string): Promise<void> {
    return this.serialize(async () => {
      cloudAllocationName(this.config.fleetId, allocationId);
      const allocations = this.state.allocations();
      if (!allocations.some((row) => row.allocationId === allocationId)) return;
      await this.state.save(allocations.map((row) => row.allocationId === allocationId ? { ...row, status: 'deleting' } : row));
      await this.reconcileLocked();
      if (this.state.allocations().some((row) => row.allocationId === allocationId)) {
        throw new Error('Cloud fleet deletion is pending.');
      }
    });
  }
  /** Retry cleanup and recover accepted creates after a crash or timeout. */
  reconcile(): Promise<{ untracked: number }> {
    return this.serialize(async () => ({ untracked: await this.reconcileLocked() }));
  }
  private async reconcileLocked(): Promise<number> {
    // DigitalOcean and Hetzner list a whole account, while Scaleway lists a
    // zone. Query each distinct zone and reject conflicting resource identities.
    const seenLocations = new Set<string>();
    const byId = new Map<string, CloudFleetVm>();
    const locationsById = new Map<string, Set<string>>();
    for (const profile of this.config.profiles) {
      const location = this.config.provider === 'scaleway' ? profile.region : 'account';
      if (seenLocations.has(location)) continue;
      seenLocations.add(location);
      for (const vm of await this.provider(profile.id).list()) {
        const previous = byId.get(vm.id);
        if (previous && previous.name !== vm.name) throw new Error('Cloud fleet has ambiguous resources.');
        byId.set(vm.id, vm);
        const locations = locationsById.get(vm.id) ?? new Set<string>();
        locations.add(location);
        locationsById.set(vm.id, locations);
      }
    }
    const remote = [...byId.values()];
    const names = new Set<string>();
    const ids = new Set<string>();
    for (const vm of remote) {
      if (names.has(vm.name) || ids.has(vm.id)) throw new Error('Cloud fleet has ambiguous resources.');
      names.add(vm.name); ids.add(vm.id);
    }
    let allocations = this.state.allocations();
    const now = Date.now();
    allocations = allocations.map((row) => {
      const found = remote.find((vm) => vm.name === row.name);
      if (found && row.vmId && found.id !== row.vmId) throw new Error('Cloud fleet allocation identity changed.');
      if (found && this.config.provider === 'scaleway' &&
          !locationsById.get(found.id)?.has(cloudFleetProfile(this.config, row.profileId).region)) {
        throw new Error('Cloud fleet allocation location changed.');
      }
      const vmId = row.vmId ?? found?.id ?? null;
      const status = row.status === 'deleting' || row.expiresAt <= now ? 'deleting' : vmId ? 'active' : 'reserved';
      return { ...row, vmId, status };
    });
    await this.state.save(allocations);
    for (const row of [...allocations]) {
      if (row.status !== 'deleting' || !row.vmId || (row.deleteAttemptAt !== null && now - row.deleteAttemptAt < DELETE_RETRY_MS)) continue;
      // Persist the attempt before issuing a potentially ambiguous delete.
      allocations = allocations.map((item) => item.allocationId === row.allocationId ? { ...item, deleteAttemptAt: now } : item);
      await this.state.save(allocations);
      const stillExists = await this.provider(row.profileId).deleteOwned({ id: row.vmId, name: row.name });
      if (!stillExists) {
        allocations = allocations.filter((item) => item.allocationId !== row.allocationId);
        await this.state.save(allocations);
      }
    }
    return remote.filter((vm) => !allocations.some((row) => row.name === vm.name && row.vmId === vm.id)).length;
  }
  async close(): Promise<void> {
    await this.serialize(async () => { this.closed = true; await this.state.close(); });
  }
}
