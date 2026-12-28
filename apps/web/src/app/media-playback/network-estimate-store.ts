import type { NetworkQualitySnapshot } from '../../../../../packages/contracts/network-quality';

type NetworkInformation = EventTarget & {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
};

type Listener = (snapshot: NetworkQualitySnapshot) => void;

const listeners = new Set<Listener>();
let snapshot: NetworkQualitySnapshot = { state: 'checking' };
let connection: NetworkInformation | null = null;
let timer: number | null = null;
let pendingProbe: AbortController | null = null;

function readPositiveNumber(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function publish(next: NetworkQualitySnapshot) {
  snapshot = next;
  for (const listener of listeners) listener(next);
}

function cancelProbe() {
  const probe = pendingProbe;
  pendingProbe = null;
  probe?.abort();
}

async function probeAppRoundTrip() {
  if (pendingProbe || !navigator.onLine || document.visibilityState !== 'visible') return;
  const probe = new AbortController();
  pendingProbe = probe;
  const startedAt = performance.now();
  const timeout = window.setTimeout(() => probe.abort(), 2_000);
  try {
    const response = await fetch('/api/ping', {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: probe.signal,
    });
    if (!response.ok) throw new Error('Status endpoint unavailable.');
    if (pendingProbe !== probe) return;
    publish({
      state: 'available',
      online: navigator.onLine,
      effectiveType: null,
      downlinkMbps: null,
      rttMs: Math.max(1, performance.now() - startedAt),
      saveData: false,
      estimateSource: 'app-round-trip',
    });
  } catch {
    if (pendingProbe === probe) publish({ state: 'unsupported', online: navigator.onLine });
  } finally {
    window.clearTimeout(timeout);
    if (pendingProbe === probe) pendingProbe = null;
  }
}

function refresh() {
  if (connection) {
    publish({
      state: 'available',
      online: navigator.onLine,
      effectiveType: connection.effectiveType ?? null,
      downlinkMbps: readPositiveNumber(connection.downlink),
      rttMs: readPositiveNumber(connection.rtt),
      saveData: connection.saveData === true,
      estimateSource: 'browser',
    });
  } else if (!navigator.onLine) {
    cancelProbe();
    publish({ state: 'unsupported', online: false });
  } else {
    void probeAppRoundTrip();
  }
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible') refresh();
  else cancelProbe();
}

function start() {
  connection = (navigator as Navigator & { connection?: NetworkInformation }).connection ?? null;
  window.addEventListener('online', refresh);
  window.addEventListener('offline', refresh);
  connection?.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', onVisibilityChange);
  if (!connection) timer = window.setInterval(refresh, 30_000);
  refresh();
}

function stop() {
  window.removeEventListener('online', refresh);
  window.removeEventListener('offline', refresh);
  connection?.removeEventListener('change', refresh);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  cancelProbe();
  connection = null;
  snapshot = { state: 'checking' };
}

// All mounted features share a single probe and browser event subscription.
export function subscribeToNetworkEstimate(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) start();
  listener(snapshot);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}
