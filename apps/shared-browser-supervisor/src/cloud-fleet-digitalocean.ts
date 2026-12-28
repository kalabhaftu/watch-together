import type { CloudFleetConfiguration } from './cloud-fleet-config.js';
import type { CloudFleetProvider, CloudFleetVm } from './cloud-fleet-provider.js';
import { cloudId, cloudList, cloudObject, cloudRequest, CloudHttpError, fleetTag, managedCloudName, numericImage } from './cloud-fleet-http.js';
import { cloudBootstrapNetworkId, privateBootstrapIp } from './cloud-bootstrap-network.js';

const BASE = 'https://api.digitalocean.com/v2/droplets';
export class DigitalOceanFleetProvider implements CloudFleetProvider {
  private readonly auth: Record<string, string>;
  constructor(private readonly config: CloudFleetConfiguration) { this.auth = { Authorization: 'Bearer ' + config.token }; }
  private vm(value: unknown): CloudFleetVm {
    const droplet = cloudObject(value);
    if (!cloudList(droplet.tags).includes(fleetTag(this.config.fleetId))) throw new Error('Cloud VM ownership could not be verified.');
    return { id: cloudId(droplet.id), name: managedCloudName(droplet.name, this.config.fleetId) };
  }
  async list(): Promise<CloudFleetVm[]> {
    const result: CloudFleetVm[] = [];
    for (let page = 1; page <= 20; page++) {
      const query = new URLSearchParams({ tag_name: fleetTag(this.config.fleetId), per_page: '100', page: String(page) });
      const response = cloudObject(await cloudRequest(BASE + '?' + query, this.auth, 'GET'));
      result.push(...cloudList(response.droplets).map((vm) => this.vm(vm)));
      const links = response.links === undefined ? {} : cloudObject(response.links);
      const pages = links.pages === undefined ? {} : cloudObject(links.pages);
      if (!pages.next) return result;
    }
    throw new Error('Cloud fleet listing exceeded the pagination limit.');
  }
  async create(name: string, userData?: string): Promise<CloudFleetVm> {
    managedCloudName(name, this.config.fleetId);
    const network = userData ? cloudBootstrapNetworkId('digitalocean') : undefined;
    const response = cloudObject(await cloudRequest(BASE, this.auth, 'POST', {
      name, region: this.config.region, size: this.config.size, image: numericImage(this.config.image),
      ssh_keys: this.config.sshKeys, tags: [fleetTag(this.config.fleetId)], backups: false,
      ...(network ? { vpc_uuid: network, user_data: userData } : {}),
    }));
    const vm = this.vm(response.droplet);
    if (vm.name !== name) throw new Error('Cloud VM name did not match the allocation.');
    return vm;
  }
  async privateAddress(vm: CloudFleetVm): Promise<string | null> {
    const id = cloudId(vm.id);
    const droplet = cloudObject(cloudObject(await cloudRequest(BASE + '/' + id, this.auth, 'GET')).droplet);
    const current = this.vm(droplet);
    if (current.id !== id || current.name !== managedCloudName(vm.name, this.config.fleetId)) throw new Error('Cloud VM ownership changed.');
    if (droplet.vpc_uuid !== cloudBootstrapNetworkId('digitalocean') || !droplet.networks) return null;
    const networks = cloudObject(droplet.networks);
    const addresses = cloudList(networks.v4).map(cloudObject)
      .filter((entry) => entry.type === 'private' && privateBootstrapIp(entry.ip_address));
    if (addresses.length > 1) throw new Error('Cloud VM private address is ambiguous.');
    return addresses.length ? addresses[0]!.ip_address as string : null;
  }
  async deleteOwned(vm: CloudFleetVm): Promise<boolean> {
    const id = cloudId(vm.id);
    try {
      const current = this.vm(cloudObject(await cloudRequest(BASE + '/' + id, this.auth, 'GET')).droplet);
      if (current.id !== id || current.name !== managedCloudName(vm.name, this.config.fleetId)) throw new Error('Cloud VM ownership changed.');
    } catch (error) { if (error instanceof CloudHttpError && error.status === 404) return false; throw error; }
    await cloudRequest(BASE + '/' + id, this.auth, 'DELETE');
    return true;
  }
}
