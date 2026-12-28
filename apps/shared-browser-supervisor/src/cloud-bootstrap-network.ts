import { isIPv4 } from 'node:net';

export function privateBootstrapIp(value: unknown): value is string {
  if (typeof value !== 'string' || !isIPv4(value)) return false;
  const [a, b] = value.split('.').map(Number);
  return a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168);
}

export function cloudBootstrapNetworkId(provider: 'digitalocean' | 'hetzner' | 'scaleway'): string {
  const id = process.env.SHARED_BROWSER_CLOUD_NETWORK_ID?.trim() ?? '';
  if (provider === 'hetzner' ? !/^\d{1,12}$/u.test(id) : !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(id)) {
    throw new Error('A private cloud network ID is required for remote browser workers.');
  }
  return id.toLowerCase();
}
