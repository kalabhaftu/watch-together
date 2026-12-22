import { isIP } from 'node:net';

export type EgressConfiguration = Readonly<{
  bindHost: string;
  port: number;
  maxConnections: number;
  maxConnectionsPerWorker: number;
  resolveTimeoutMs: number;
  connectTimeoutMs: number;
  idleTimeoutMs: number;
}>;

export function loadEgressConfiguration(): EgressConfiguration {
  const bindHost = process.env.SHARED_BROWSER_EGRESS_BIND_HOST?.trim() || '0.0.0.0';
  const port = parseInteger(process.env.SHARED_BROWSER_EGRESS_PORT, 3128, 3128, 3128);
  const maxConnections = parseInteger(process.env.SHARED_BROWSER_EGRESS_MAX_CONNECTIONS, 96, 1, 128);
  const maxConnectionsPerWorker = parseInteger(process.env.SHARED_BROWSER_EGRESS_MAX_CONNECTIONS_PER_WORKER, 32, 1, 128);
  if (isIP(bindHost) === 0) throw invalidConfiguration();
  return Object.freeze({
    bindHost,
    port,
    maxConnections,
    maxConnectionsPerWorker,
    resolveTimeoutMs: 5_000,
    connectTimeoutMs: 5_000,
    idleTimeoutMs: 300_000,
  });
}

function parseInteger(raw: string | undefined, fallback: number, minimum: number, maximum: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  if (!/^\d{1,5}$/u.test(raw.trim())) throw invalidConfiguration();
  const value = Number(raw.trim());
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) throw invalidConfiguration();
  return value;
}

function invalidConfiguration(): Error {
  return new Error('Shared browser egress configuration is invalid.');
}
