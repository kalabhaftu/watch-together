import { isIP } from 'node:net';
import type { SessionNetwork } from './docker-session-network.js';
import { EGRESS_NETWORK_ALIAS, TURN_NETWORK_ALIAS, isRecord, workerUnavailable } from './docker-worker-config.js';

/** Pin only the two trusted session endpoints. runsc cannot reliably use Docker's embedded DNS. */
export function workerHostMappings(network: SessionNetwork): string[] {
  if (!network.expectedIds.has(network.egressId) || !network.expectedIds.has(network.turnId) ||
      network.egressId === network.turnId) throw workerUnavailable();

  const egress = endpointAddress(network, network.egressId);
  const turn = endpointAddress(network, network.turnId);
  if (egress === turn) throw workerUnavailable();
  return [`${EGRESS_NETWORK_ALIAS}:${egress}`, `${TURN_NETWORK_ALIAS}:${turn}`];
}

export function workerHostsMatch(actual: unknown, network: SessionNetwork): boolean {
  if (!Array.isArray(actual) || actual.length !== 2 || !actual.every((entry) => typeof entry === 'string')) return false;
  const expected = workerHostMappings(network);
  return new Set(actual).size === expected.length && expected.every((entry) => actual.includes(entry));
}

function endpointAddress(network: SessionNetwork, id: string): string {
  const containers = network.inspect.Containers;
  const endpoint = isRecord(containers) ? containers[id] : null;
  const address = isRecord(endpoint) && typeof endpoint.IPv4Address === 'string' ? endpoint.IPv4Address : '';
  const parsed = parseCidr(address);
  if (!parsed || !isPrivateIpv4(parsed.ip)) throw workerUnavailable();

  const ipam = network.inspect.IPAM;
  const subnets = isRecord(ipam) && Array.isArray(ipam.Config) ? ipam.Config : [];
  const belongsToNetwork = subnets.some((entry) => {
    const subnet = isRecord(entry) && typeof entry.Subnet === 'string' ? parseCidr(entry.Subnet) : null;
    return subnet !== null && subnet.prefix === parsed.prefix &&
      (subnet.numeric & subnet.mask) === (parsed.numeric & subnet.mask);
  });
  if (!belongsToNetwork) throw workerUnavailable();
  return parsed.ip;
}

function parseCidr(value: string): { ip: string; prefix: number; numeric: number; mask: number } | null {
  const match = /^([^/]+)\/(\d{1,2})$/u.exec(value);
  if (!match || isIP(match[1]!) !== 4) return null;
  const prefix = Number(match[2]);
  if (prefix < 1 || prefix > 32) return null;
  const ip = match[1]!;
  const numeric = ip.split('.').reduce((result, part) => ((result << 8) | Number(part)) >>> 0, 0);
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return { ip, prefix, numeric, mask };
}

function isPrivateIpv4(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168);
}
