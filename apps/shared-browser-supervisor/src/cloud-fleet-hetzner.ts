import type { CloudFleetConfiguration } from './cloud-fleet-config.js';
import type { CloudFleetProvider, CloudFleetVm } from './cloud-fleet-provider.js';
import { cloudId, cloudList, cloudObject, cloudRequest, CloudHttpError, managedCloudName, numericImage } from './cloud-fleet-http.js';

const BASE = 'https://api.hetzner.cloud/v1/servers';
const LABEL = 'watch-sb-fleet';
export class HetznerFleetProvider implements CloudFleetProvider {
  private readonly auth: Record<string, string>;
  constructor(private readonly config: CloudFleetConfiguration) { this.auth = { Authorization: 'Bearer ' + config.token }; }
  private vm(value: unknown): CloudFleetVm {
    const server = cloudObject(value);
    if (cloudObject(server.labels)[LABEL] !== this.config.fleetId) throw new Error('Cloud VM ownership could not be verified.');
    return { id: cloudId(server.id), name: managedCloudName(server.name, this.config.fleetId) };
  }
  async list(): Promise<CloudFleetVm[]> {
    const result: CloudFleetVm[] = [];
    for (let page = 1; page <= 20; page++) {
      const query = new URLSearchParams({ label_selector: LABEL + '=' + this.config.fleetId, per_page: '100', page: String(page) });
      const response = cloudObject(await cloudRequest(BASE + '?' + query, this.auth, 'GET'));
      result.push(...cloudList(response.servers).map((vm) => this.vm(vm)));
      const next = cloudObject(cloudObject(response.meta).pagination).next_page;
      if (next === null || next === undefined) return result;
      if (next !== page + 1) throw new Error('Invalid cloud fleet pagination.');
    }
    throw new Error('Cloud fleet listing exceeded the pagination limit.');
  }
  async create(name: string): Promise<CloudFleetVm> {
    managedCloudName(name, this.config.fleetId);
    const response = cloudObject(await cloudRequest(BASE, this.auth, 'POST', {
      name, location: this.config.region, server_type: this.config.size, image: numericImage(this.config.image),
      ssh_keys: this.config.sshKeys.map(Number), labels: { [LABEL]: this.config.fleetId }, start_after_create: true,
    }));
    const vm = this.vm(response.server);
    if (vm.name !== name) throw new Error('Cloud VM name did not match the allocation.');
    return vm;
  }
  async deleteOwned(vm: CloudFleetVm): Promise<boolean> {
    const id = cloudId(vm.id);
    try {
      const current = this.vm(cloudObject(await cloudRequest(BASE + '/' + id, this.auth, 'GET')).server);
      if (current.id !== id || current.name !== managedCloudName(vm.name, this.config.fleetId)) throw new Error('Cloud VM ownership changed.');
    } catch (error) { if (error instanceof CloudHttpError && error.status === 404) return false; throw error; }
    await cloudRequest(BASE + '/' + id, this.auth, 'DELETE');
    return true;
  }
}
