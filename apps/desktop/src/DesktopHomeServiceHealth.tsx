import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';

type ApiHealth = { live: boolean; ready: boolean };
type HealthState = 'checking' | 'ready' | 'live' | 'unavailable';

const REFRESH_INTERVAL_MS = 30_000;

function readApiHealth(value: unknown): ApiHealth | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 2 || !Object.hasOwn(record, 'live') || !Object.hasOwn(record, 'ready')) return null;
  return typeof record.live === 'boolean' && typeof record.ready === 'boolean'
    ? { live: record.live, ready: record.ready }
    : null;
}

function apiLabel(apiOrigin: string): string {
  try {
    return new URL(apiOrigin).host;
  } catch {
    return 'API address not configured';
  }
}

function statusLabel(state: HealthState): string {
  if (state === 'ready') return 'Ready';
  if (state === 'live') return 'Starting';
  if (state === 'unavailable') return 'Unavailable';
  return 'Checking';
}

function statusMessage(state: HealthState): string {
  if (state === 'ready') return 'The shared API is responding and ready for requests.';
  if (state === 'live') return 'The API is responding but is not ready for requests yet.';
  if (state === 'unavailable') return 'The API could not be reached. Check the connection and try again.';
  return 'Checking the shared API connection…';
}

export function DesktopHomeServiceHealth({ apiOrigin }: { apiOrigin: string }) {
  const [healthState, setHealthState] = useState<HealthState>('checking');
  const [refreshing, setRefreshing] = useState(false);
  const requestVersionRef = useRef(0);
  const mountedRef = useRef(false);

  const refresh = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;
    setRefreshing(true);

    try {
      const result: unknown = await invoke('desktop_check_api');
      const health = readApiHealth(result);
      if (!health) throw new Error('Unexpected API health response.');
      if (mountedRef.current && requestVersion === requestVersionRef.current) {
        setHealthState(health.live ? (health.ready ? 'ready' : 'live') : 'unavailable');
      }
    } catch {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setHealthState('unavailable');
    } finally {
      if (mountedRef.current && requestVersion === requestVersionRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const interval = window.setInterval(refreshWhenVisible, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  return (
    <section className="desktop-home-service-health" aria-labelledby="desktop-home-service-health-title">
      <div className="desktop-home-service-health-heading">
        <div>
          <h2 id="desktop-home-service-health-title">Shared API</h2>
        </div>
        <span className={`api-status api-status-${healthState === 'live' ? 'checking' : healthState}`} role="status">
          <span aria-hidden="true" />{statusLabel(healthState)}
        </span>
      </div>
      {healthState === 'live' || healthState === 'unavailable' ? (
        <p className="desktop-home-service-health-message" role="status">{statusMessage(healthState)}</p>
      ) : null}
      <div className="desktop-home-service-health-footer">
        <span className="desktop-home-service-health-origin">{apiLabel(apiOrigin)}</span>
        <button className="text-button" type="button" onClick={() => void refresh()} disabled={refreshing}>
          {refreshing ? 'Checking…' : 'Check again'}
        </button>
      </div>
    </section>
  );
}
