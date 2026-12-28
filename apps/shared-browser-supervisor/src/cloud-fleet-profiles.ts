import { createHash } from 'node:crypto';
import type { CloudFleetConfiguration, CloudFleetProfile } from './cloud-fleet-config.js';

export function cloudFleetProfile(config: CloudFleetConfiguration, id = 'default'): CloudFleetProfile {
  const profile = config.profiles.find((entry) => entry.id === id);
  if (!profile) throw new Error('Cloud fleet profile is unavailable.');
  return profile;
}

/** Bind durable allocations to their infrastructure without storing credentials. */
export function cloudFleetProfileIdentity(config: CloudFleetConfiguration, id: string): string {
  const profile = cloudFleetProfile(config, id);
  return createHash('sha256').update(JSON.stringify([
    config.provider, config.fleetId, config.project, config.sshKeys,
    profile.id, profile.region, profile.size, profile.image, profile.networkId,
  ])).digest('hex');
}

export function cloudFleetProfileConfiguration(config: CloudFleetConfiguration, id: string): CloudFleetConfiguration {
  return { ...config, ...cloudFleetProfile(config, id) };
}
