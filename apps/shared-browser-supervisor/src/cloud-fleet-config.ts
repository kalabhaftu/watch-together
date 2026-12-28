import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { isSharedBrowserCloudProfileId, isSharedBrowserCloudProfileLabel } from '../../../packages/contracts/shared-browser-cloud-profiles.js';
import { cloudBootstrapNetworkId } from './cloud-bootstrap-network.js';
import { readBootstrapPrivateFile } from './cloud-bootstrap-files.js';

export type CloudProviderName = 'digitalocean' | 'hetzner' | 'scaleway';
export type CloudFleetProfile = { id: string; label: string; region: string; size: string; image: string; networkId: string };
export type CloudFleetConfiguration = {
  provider: CloudProviderName; fleetId: string; region: string; size: string; image: string;
  networkId: string; profiles: CloudFleetProfile[];
  token: string; sshKeys: string[]; project: string | null; maxVms: number; stateFile: string;
};

function validLocation(region: unknown, size: unknown, image: unknown): boolean {
  return typeof region === 'string' && /^[a-z0-9-]{2,40}$/u.test(region) &&
    typeof size === 'string' && /^[A-Za-z0-9-]{1,64}$/u.test(size) &&
    typeof image === 'string' && /^[A-Za-z0-9_-]{1,100}$/u.test(image);
}

async function readProfiles(provider: CloudProviderName, fallback: CloudFleetProfile): Promise<CloudFleetProfile[]> {
  const path = process.env.SHARED_BROWSER_CLOUD_PROFILES_FILE?.trim();
  if (!path) return [fallback];
  const value: unknown = JSON.parse((await readBootstrapPrivateFile(path, 16_384)).toString('utf8'));
  if (!Array.isArray(value) || value.length > 7) throw new Error('Invalid cloud fleet profiles.');
  const profiles = [fallback];
  for (const entry of value as unknown[]) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).length !== 5) throw new Error('Invalid cloud fleet profile.');
    const row = entry as Record<string, unknown>;
    if (!isSharedBrowserCloudProfileId(row.id) || profiles.some((profile) => profile.id === row.id) ||
        !isSharedBrowserCloudProfileLabel(row.label) || !validLocation(row.region, row.size, row.image) ||
        typeof row.networkId !== 'string') throw new Error('Invalid cloud fleet profile.');
    profiles.push({ id: row.id, label: row.label, region: row.region as string, size: row.size as string,
      image: row.image as string, networkId: cloudBootstrapNetworkId(provider, row.networkId) });
  }
  return profiles;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing ' + name + '.');
  return value;
}

async function readToken(path: string): Promise<string> {
  if (!isAbsolute(path)) throw new Error('Cloud fleet token file must be absolute.');
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 4096 || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) {
      throw new Error('Cloud fleet token file must be a private regular file.');
    }
    const token = (await file.readFile('utf8')).trim();
    if (!/^[\x21-\x7e]{8,4096}$/u.test(token)) throw new Error('Cloud fleet token is invalid.');
    return token;
  } finally { await file.close(); }
}

/** Disabled unless explicitly opted in. Loading configuration never contacts a provider. */
export async function loadCloudFleetConfiguration(): Promise<CloudFleetConfiguration | null> {
  const enabled = process.env.SHARED_BROWSER_CLOUD_ENABLED?.trim();
  if (!enabled || enabled === 'false') return null;
  if (enabled !== 'true') throw new Error('SHARED_BROWSER_CLOUD_ENABLED must be true or false.');
  const provider = required('SHARED_BROWSER_CLOUD_PROVIDER');
  if (provider !== 'digitalocean' && provider !== 'hetzner' && provider !== 'scaleway') throw new Error('Unsupported cloud fleet provider.');
  const fleetId = required('SHARED_BROWSER_CLOUD_FLEET_ID');
  const region = required('SHARED_BROWSER_CLOUD_REGION');
  const size = required('SHARED_BROWSER_CLOUD_SIZE');
  const image = required('SHARED_BROWSER_CLOUD_IMAGE');
  const stateFile = required('SHARED_BROWSER_CLOUD_STATE_FILE');
  const maxRaw = required('SHARED_BROWSER_CLOUD_MAX_VMS');
  if (!/^[a-z0-9]{8,20}$/u.test(fleetId) || !validLocation(region, size, image) ||
      !isAbsolute(stateFile) || !/^[1-8]$/u.test(maxRaw)) throw new Error('Invalid cloud fleet configuration.');
  const sshKeys = (process.env.SHARED_BROWSER_CLOUD_SSH_KEYS ?? '').split(',').map((key) => key.trim()).filter(Boolean);
  if (sshKeys.length > 20 || sshKeys.some((key) => !/^[A-Za-z0-9:._-]{1,100}$/u.test(key)) ||
      (provider === 'hetzner' && sshKeys.some((key) => !/^\d{1,15}$/u.test(key))) ||
      (provider === 'scaleway' && sshKeys.length > 0)) throw new Error('Invalid cloud fleet SSH keys.');
  const project = provider === 'scaleway' ? required('SHARED_BROWSER_CLOUD_PROJECT') : null;
  if (project && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(project)) {
    throw new Error('Invalid Scaleway project ID.');
  }
  const networkId = cloudBootstrapNetworkId(provider, process.env.SHARED_BROWSER_CLOUD_NETWORK_ID);
  const profiles = await readProfiles(provider, { id: 'default', label: 'Default', region, size, image, networkId });
  return { provider, fleetId, region, size, image, networkId, profiles, stateFile, maxVms: Number(maxRaw), sshKeys, project,
    token: await readToken(required('SHARED_BROWSER_CLOUD_TOKEN_FILE')) };
}
