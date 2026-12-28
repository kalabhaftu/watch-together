import type { CloudFleetConfiguration } from './cloud-fleet-config.js';
import { DigitalOceanFleetProvider } from './cloud-fleet-digitalocean.js';
import { HetznerFleetProvider } from './cloud-fleet-hetzner.js';
import { ScalewayFleetProvider } from './cloud-fleet-scaleway.js';

export type CloudFleetVm = { id: string; name: string };
export interface CloudFleetProvider {
  list(): Promise<CloudFleetVm[]>;
  create(name: string): Promise<CloudFleetVm>;
  ensureStarted?(vm: CloudFleetVm): Promise<void>;
  /** Returns false only after the provider confirms the VM is absent. */
  deleteOwned(vm: CloudFleetVm): Promise<boolean>;
}
export function createCloudFleetProvider(config: CloudFleetConfiguration): CloudFleetProvider {
  switch (config.provider) {
    case 'digitalocean': return new DigitalOceanFleetProvider(config);
    case 'hetzner': return new HetznerFleetProvider(config);
    case 'scaleway': return new ScalewayFleetProvider(config);
  }
}
