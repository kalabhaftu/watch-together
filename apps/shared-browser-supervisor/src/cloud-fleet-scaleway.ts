import type { CloudFleetConfiguration } from './cloud-fleet-config.js';
import type { CloudFleetProvider, CloudFleetVm } from './cloud-fleet-provider.js';
import { cloudId, cloudList, cloudObject, cloudRequest, CloudHttpError, fleetTag, managedCloudName } from './cloud-fleet-http.js';
import { cloudBootstrapNetworkId, privateBootstrapIp } from './cloud-bootstrap-network.js';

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
  async create(name: string, userData?: string): Promise<CloudFleetVm> {
    managedCloudName(name, this.config.fleetId);
    const network = userData ? cloudBootstrapNetworkId('scaleway') : undefined;
    const response = cloudObject(await cloudRequest(this.base, this.auth, 'POST', {
      name, commercial_type: this.config.size, image: this.config.image, project: this.config.project,
      dynamic_ip_required: true, tags: [fleetTag(this.config.fleetId)],
      // Termination removes local volumes. Block volumes would remain billable.
      // The selected image and instance type must support local SSD storage.
      volumes: { '0': { volume_type: 'l_ssd', boot: true } },
    }));
    const vm = this.vm(response.server);
    if (vm.name !== name) throw new Error('Cloud VM name did not match the allocation.');
    if (network && userData) {
      await cloudRequest(this.base + '/' + vm.id + '/private_nics', this.auth, 'POST', { private_network_id: network });
      await cloudRequest(this.userDataUrl(vm), this.auth, 'PUT', { content: userData });
    }
    return vm;
  }
  private userDataUrl(vm: CloudFleetVm): string {
    return 'https://api.scaleway.com/instance/v2alpha1/zones/' + this.config.region + '/servers/' + cloudId(vm.id) + '/user-data/cloud-init';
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
    // Never start an interrupted create before its network and cloud-init are present.
    const network = cloudBootstrapNetworkId('scaleway');
    const nics = cloudList(server.private_nics).map(cloudObject);
    if (!nics.some((nic) => nic.private_network_id === network)) throw new Error('Cloud VM private network is unavailable.');
    const data = cloudObject(await cloudRequest(this.userDataUrl(vm), this.auth, 'GET'));
    if (typeof data.content !== 'string' || !data.content.startsWith('#!/bin/sh\n')) throw new Error('Cloud VM bootstrap is unavailable.');
    await cloudRequest(this.base + '/' + cloudId(vm.id) + '/action', this.auth, 'POST', { action: 'poweron' });
  }
  async privateAddress(vm: CloudFleetVm): Promise<string | null> {
    const server = await this.owned(vm);
    const network = cloudBootstrapNetworkId('scaleway');
    const nics = cloudList(server.private_nics).map(cloudObject).filter((nic) => nic.private_network_id === network);
    if (nics.length > 1) throw new Error('Cloud VM private network is ambiguous.');
    if (!nics.length) return null;
    const nicId = cloudId(nics[0]!.id);
    const region = this.config.region.replace(/-\d+$/u, '');
    const query = new URLSearchParams({ resource_id: nicId, resource_type: 'instance_private_nic',
      private_network_id: network, is_ipv6: 'false', project_id: this.config.project! });
    const response = cloudObject(await cloudRequest('https://api.scaleway.com/ipam/v1/regions/' + region + '/ips?' + query, this.auth, 'GET'));
    const addresses = cloudList(response.ips).map(cloudObject).filter((ip) => {
      const resource = cloudObject(ip.resource), source = cloudObject(ip.source);
      return resource.id === nicId && resource.type === 'instance_private_nic' &&
        source.private_network_id === network && ip.project_id === this.config.project && ip.is_ipv6 === false;
    }).map((ip) => typeof ip.address === 'string' ? ip.address.split('/')[0] : null).filter(privateBootstrapIp);
    if (addresses.length > 1) throw new Error('Cloud VM private address is ambiguous.');
    return addresses[0] ?? null;
  }
  async deleteOwned(vm: CloudFleetVm): Promise<boolean> {
    let server: Record<string, unknown>;
    try { server = await this.owned(vm); }
    catch (error) { if (error instanceof CloudHttpError && error.status === 404) return false; throw error; }
    const volumes = Object.values(cloudObject(server.volumes));
    if (volumes.length === 0 || volumes.some((volume) => cloudObject(volume).volume_type !== 'l_ssd')) {
      throw new Error('Cloud VM has volumes requiring operator review.');
    }
    const nics = cloudList(server.private_nics).map(cloudObject);
    const network = cloudBootstrapNetworkId('scaleway');
    if (nics.some((nic) => nic.private_network_id !== network)) {
      throw new Error('Cloud VM has private networks requiring operator review.');
    }
    // Remove the fleet-created NICs from this owned VM before termination.
    for (const nic of nics) {
      await cloudRequest(this.base + '/' + cloudId(vm.id) + '/private_nics/' + cloudId(nic.id), this.auth, 'DELETE');
    }
    await cloudRequest(this.base + '/' + cloudId(vm.id) + '/action', this.auth, 'POST', { action: 'terminate' });
    return true;
  }
}
