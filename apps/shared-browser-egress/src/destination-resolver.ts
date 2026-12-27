import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isGloballyRoutableAddress, parseDestinationHost } from './ip-policy.js';

export type PinnedAddress = Readonly<{ address: string; family: 4 | 6 }>;
export type PinnedDestination = Readonly<{ host: string; addresses: readonly PinnedAddress[]; port: 80 | 443 }>;

export class DestinationResolutionError extends Error {
  constructor(readonly reason: 'policy' | 'dns') {
    super('Destination is unavailable.');
    this.name = 'DestinationResolutionError';
  }
}

export async function resolvePinnedDestination(
  rawHost: string,
  port: 80 | 443,
  timeoutMs: number,
): Promise<PinnedDestination> {
  const host = parseDestinationHost(rawHost);
  if (!host) throw destinationDenied();
  const literalFamily = isIP(host);
  if (literalFamily !== 0) {
    if (!isGloballyRoutableAddress(host)) throw destinationDenied();
    return { host, addresses: [{ address: host, family: literalFamily as 4 | 6 }], port };
  }

  let records: ReadonlyArray<Readonly<{ address: string; family: number }>>;
  try {
    records = await withTimeout(lookup(host, { all: true, verbatim: true }), timeoutMs);
  } catch {
    throw new DestinationResolutionError('dns');
  }
  if (records.length === 0) throw new DestinationResolutionError('dns');
  if (records.length > 32) throw destinationDenied();
  const seen = new Set<string>();
  const candidates: PinnedAddress[] = [];
  for (const record of records) {
    if (
      !record || (record.family !== 4 && record.family !== 6) ||
      !isGloballyRoutableAddress(record.address)
    ) throw destinationDenied();
    const key = `${record.family}:${record.address}`;
    // System resolvers may return the same public address more than once.
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({ address: record.address, family: record.family });
  }
  if (candidates.length === 0) throw destinationDenied();
  candidates.sort((left, right) => left.family - right.family);
  return { host, addresses: candidates, port };
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DNS resolution timed out.')), milliseconds);
    timer.unref();
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

function destinationDenied(): DestinationResolutionError {
  return new DestinationResolutionError('policy');
}
