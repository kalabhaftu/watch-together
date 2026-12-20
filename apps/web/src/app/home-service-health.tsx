'use client';

import { useCallback, useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Refresh01Icon } from '@hugeicons/core-free-icons';

type ApiStatus = 'checking' | 'online' | 'offline';
type DatabaseStatus = 'checking' | 'ready' | 'unavailable' | 'unknown';
type StatusPayload = {
  api: 'online' | 'offline';
  database: 'ready' | 'unavailable' | 'unknown';
  checkedAt: string;
};

function isStatusPayload(value: unknown): value is StatusPayload {
  if (typeof value !== 'object' || value === null) return false;
  if (!('api' in value) || !('database' in value) || !('checkedAt' in value)) return false;
  return (
    (value.api === 'online' || value.api === 'offline') &&
    (value.database === 'ready' || value.database === 'unavailable' || value.database === 'unknown') &&
    typeof value.checkedAt === 'string' &&
    Number.isFinite(Date.parse(value.checkedAt))
  );
}

function formatTime(value: string | null) {
  if (!value) return 'Waiting for first check';
  return `Last checked ${new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

export function HomeServiceHealth() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');
  const [databaseStatus, setDatabaseStatus] = useState<DatabaseStatus>('checking');
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const checkServices = useCallback(async () => {
    setChecking(true);
    try {
      const result = await fetch('/api/status', {
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
      });
      const payload: unknown = await result.json();
      if (!result.ok || !isStatusPayload(payload)) throw new Error('Unexpected status response');

      setApiStatus(payload.api);
      setDatabaseStatus(payload.database);
      setCheckedAt(payload.checkedAt);
    } catch {
      setApiStatus('offline');
      setDatabaseStatus('unknown');
      setCheckedAt(new Date().toISOString());
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkServices();
    const timer = window.setInterval(() => void checkServices(), 30_000);
    return () => window.clearInterval(timer);
  }, [checkServices]);

  if (apiStatus !== 'offline' && databaseStatus !== 'unavailable') return null;
  return (
    <div className="form-message" role="status">
      {apiStatus === 'offline' ? 'Can’t connect to Watch.' : 'Your data is temporarily unavailable.'}{' '}
      {formatTime(checkedAt)}{' '}
      <button className="text-button" type="button" onClick={() => void checkServices()} disabled={checking}>
        <HugeiconsIcon icon={Refresh01Icon} size={16} aria-hidden /> {checking ? 'Checking…' : 'Retry'}
      </button>
    </div>
  );
}
