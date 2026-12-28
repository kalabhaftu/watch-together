import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

export type CloudProviderName = 'digitalocean' | 'hetzner' | 'scaleway';
export type CloudFleetConfiguration = {
  provider: CloudProviderName; fleetId: string; region: string; size: string; image: string;
  token: string; sshKeys: string[]; project: string | null; maxVms: number; stateFile: string;
};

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
  if (!/^[a-z0-9]{8,20}$/u.test(fleetId) || !/^[a-z0-9-]{2,40}$/u.test(region) ||
      !/^[A-Za-z0-9-]{1,64}$/u.test(size) || !/^[A-Za-z0-9_-]{1,100}$/u.test(image) ||
      !isAbsolute(stateFile) || !/^[1-8]$/u.test(maxRaw)) throw new Error('Invalid cloud fleet configuration.');
  const sshKeys = (process.env.SHARED_BROWSER_CLOUD_SSH_KEYS ?? '').split(',').map((key) => key.trim()).filter(Boolean);
  if (sshKeys.length > 20 || sshKeys.some((key) => !/^[A-Za-z0-9:._-]{1,100}$/u.test(key)) ||
      (provider === 'hetzner' && sshKeys.some((key) => !/^\d{1,15}$/u.test(key))) ||
      (provider === 'scaleway' && sshKeys.length > 0)) throw new Error('Invalid cloud fleet SSH keys.');
  const project = provider === 'scaleway' ? required('SHARED_BROWSER_CLOUD_PROJECT') : null;
  if (project && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(project)) {
    throw new Error('Invalid Scaleway project ID.');
  }
  return { provider, fleetId, region, size, image, stateFile, maxVms: Number(maxRaw), sshKeys, project,
    token: await readToken(required('SHARED_BROWSER_CLOUD_TOKEN_FILE')) };
}
