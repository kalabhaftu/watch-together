import type { CloudFleetConfiguration } from './cloud-fleet-config.js';
import type { CloudFleetProvider, CloudFleetVm } from './cloud-fleet-provider.js';
import { cloudId, cloudList, cloudObject, cloudRequest, CloudHttpError, fleetTag, managedCloudName } from './cloud-fleet-http.js';

export class ScalewayFleetProvider implements CloudFleetProvider {
  private readonly base: string;
  private readonly auth: Record<string, string>;
  constructor(private readonly config: CloudFleetConfiguration) {
    this.base = 'https://api.scaleway.com/instance/v1/zones/' + config.region + '/servers';
    this.auth = { 'X-Auth-Token': config.token };
  }
  private vm(value: unknown): CloudFleetVm {
    const server = cloudObject(value);
    if (!cloudList(server.tags).includes(fleetTag(this.config.fleetId))) throw new Error('Cloud VM ownership could not be verified.');
    return { id: cloudId(server.id), name: managedCloudName(server.name, this.config.fleetId) };
  }
  async list(): Promise<CloudFleetVm[]> {
    const result: CloudFleetVm[] = [];
    for (let page = 1; page <= 20; page++) {
      const query = new URLSearchParams({ tags: fleetTag(this.config.fleetId), project: this.config.project!, per_page: '100', page: String(page) });
      const response = cloudObject(await cloudRequest(this.base + '?' + query, this.auth, 'GET'));
      const servers = cloudList(response.servers);
      result.push(...servers.map((vm) => this.vm(vm)));
      if (servers.length < 100) return result;
    }
    throw new Error('Cloud fleet listing exceeded the pagination limit.');
  }
  async create(name: string): Promise<CloudFleetVm> {
    managedCloudName(name, this.config.fleetId);
    const response = cloudObject(await cloudRequest(this.base, this.auth, 'POST', {
      name, commercial_type: this.config.size, image: this.config.image, project: this.config.project,
      dynamic_ip_required: true, tags: [fleetTag(this.config.fleetId)],
      // Termination removes local volumes. Block volumes would remain billable.
      // The selected image and instance type must support local SSD storage.
      volumes: { '0': { volume_type: 'l_ssd', boot: true } },
    }));
    const vm = this.vm(response.server);
    if (vm.name !== name) throw new Error('Cloud VM name did not match the allocation.');
    return vm;
  }
  private async owned(vm: CloudFleetVm): Promise<Record<string, unknown>> {
    const id = cloudId(vm.id);
    const server = cloudObject(cloudObject(await cloudRequest(this.base + '/' + id, this.auth, 'GET')).server);
    const current = this.vm(server);
    if (current.id !== id || current.name !== managedCloudName(vm.name, this.config.fleetId)) throw new Error('Cloud VM ownership changed.');
    return server;
  }
  async ensureStarted(vm: CloudFleetVm): Promise<void> {
    const server = await this.owned(vm);
    if (server.state === 'running' || server.state === 'starting') return;
    if (server.state !== 'stopped' && server.state !== 'stopped in place') throw new Error('Cloud VM is not ready to start.');
    await cloudRequest(this.base + '/' + cloudId(vm.id) + '/action', this.auth, 'POST', { action: 'poweron' });
  }
  async deleteOwned(vm: CloudFleetVm): Promise<boolean> {
    try {
      const server = await this.owned(vm);
      const volumes = Object.values(cloudObject(server.volumes));
      if (volumes.length === 0 || volumes.some((volume) => cloudObject(volume).volume_type !== 'l_ssd')) {
        throw new Error('Cloud VM has volumes requiring operator review.');
      }
    }
    catch (error) { if (error instanceof CloudHttpError && error.status === 404) return false; throw error; }
    await cloudRequest(this.base + '/' + cloudId(vm.id) + '/action', this.auth, 'POST', { action: 'terminate' });
    return true;
  }
}
