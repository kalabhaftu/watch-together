import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';

const IPV4_BLOCKED = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/4',
  '240.0.0.0/4',
  // Azure's host virtual IP is globally numbered but has link-local service semantics.
  '168.63.129.16/32',
].map(parseIpv4Network);

const IPV6_EXCLUDED = [
  { network: Uint8Array.of(0x20, 0x01, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), prefix: 23 },
  { network: Uint8Array.of(0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), prefix: 32 },
  { network: Uint8Array.of(0x20, 0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), prefix: 16 },
  { network: Uint8Array.of(0x3f, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), prefix: 20 },
];

export function isGloballyRoutableAddress(rawAddress: string): boolean {
  const address = unbracket(rawAddress);
  const family = isIP(address);
  if (family === 4) {
    const bytes = parseIpv4(address);
    if (!bytes) return false;
    return IPV4_BLOCKED.every(({ network, prefix }) => !matchesPrefix(bytes, network, prefix));
  }
  if (family !== 6 || address.includes('%')) return false;
  const bytes = parseIpv6(address);
  if (!bytes) return false;

  // Accept only IPv6 global unicast space 2000::/3, then carve out special assignments.
  if ((bytes[0]! & 0xe0) !== 0x20) return false;
  if (bytes.slice(0, 10).every((byte) => byte === 0) && bytes[10] === 0xff && bytes[11] === 0xff) return false;
  return IPV6_EXCLUDED.every(({ network, prefix }) => !matchesPrefix(bytes, network, prefix));
}

export function isLoopbackAddress(rawAddress: string | undefined): boolean {
  if (!rawAddress) return false;
  const address = unbracket(rawAddress);
  const family = isIP(address);
  if (family === 4) return address === '127.0.0.1';
  if (family !== 6 || address.includes('%')) return false;
  const bytes = parseIpv6(address);
  return !!bytes && bytes.slice(0, 15).every((byte) => byte === 0) && bytes[15] === 1;
}

export function parseDestinationHost(rawHost: string): string | null {
  const host = unbracket(rawHost);
  if (!host || host.includes('%') || /[\s/@?#\\]/u.test(host)) return null;
  if (isIP(host) !== 0) return isGloballyRoutableAddress(host) ? host : null;
  const ascii = domainToASCII(host);
  if (!ascii) return null;
  const normalized = ascii.toLowerCase().replace(/\.$/u, '');
  if (
    !normalized || !normalized.includes('.') || normalized.length > 253 || normalized.includes('..') ||
    !normalized.split('.').every((label) => label.length > 0 && label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(label)) ||
    normalized === 'localhost' || normalized.endsWith('.localhost') || normalized.endsWith('.local') ||
    normalized.endsWith('.internal') || normalized.endsWith('.home.arpa') || normalized.endsWith('.arpa') ||
    ['example', 'invalid', 'test', 'onion'].some((suffix) => normalized === suffix || normalized.endsWith(`.${suffix}`))
  ) return null;
  return normalized;
}

function parseIpv4Network(raw: string): { network: Uint8Array; prefix: number } {
  const [address, rawPrefix] = raw.split('/');
  const bytes = parseIpv4(address ?? '');
  const prefix = Number(rawPrefix);
  if (!bytes || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) throw new Error('Invalid IPv4 policy range.');
  return { network: bytes, prefix };
}

function parseIpv4(raw: string): Uint8Array | null {
  if (isIP(raw) !== 4) return null;
  const values = raw.split('.').map(Number);
  if (values.length !== 4 || values.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) return null;
  return Uint8Array.from(values);
}

function parseIpv6(raw: string): Uint8Array | null {
  if (isIP(raw) !== 6 || raw.includes('%')) return null;
  let expanded = raw.toLowerCase();
  const lastColon = expanded.lastIndexOf(':');
  if (expanded.includes('.')) {
    if (lastColon < 0) return null;
    const ipv4 = parseIpv4(expanded.slice(lastColon + 1));
    if (!ipv4) return null;
    const first = ((ipv4[0]! << 8) | ipv4[1]!).toString(16);
    const second = ((ipv4[2]! << 8) | ipv4[3]!).toString(16);
    expanded = `${expanded.slice(0, lastColon + 1)}${first}:${second}`;
  }
  const sides = expanded.split('::');
  if (sides.length > 2) return null;
  const left = sides[0] ? sides[0].split(':') : [];
  const right = sides.length === 2 && sides[1] ? sides[1].split(':') : [];
  const zeros = sides.length === 2 ? 8 - left.length - right.length : 0;
  if ((sides.length === 1 && left.length !== 8) || (sides.length === 2 && zeros < 1)) return null;
  const groups = [...left, ...Array.from({ length: zeros }, () => '0'), ...right];
  if (groups.length !== 8 || groups.some((part) => !/^[\da-f]{1,4}$/u.test(part))) return null;
  const bytes = new Uint8Array(16);
  groups.forEach((part, index) => {
    const value = Number.parseInt(part, 16);
    bytes[index * 2] = value >> 8;
    bytes[index * 2 + 1] = value & 0xff;
  });
  return bytes;
}

function matchesPrefix(address: Uint8Array, network: Uint8Array, prefix: number): boolean {
  const fullBytes = Math.floor(prefix / 8);
  const remainingBits = prefix % 8;
  for (let index = 0; index < fullBytes; index += 1) {
    if (address[index] !== network[index]) return false;
  }
  if (remainingBits === 0) return true;
  const mask = 0xff << (8 - remainingBits) & 0xff;
  return (address[fullBytes]! & mask) === (network[fullBytes]! & mask);
}

function unbracket(address: string): string {
  if (address.startsWith('[') && address.endsWith(']')) return address.slice(1, -1);
  return address;
}
