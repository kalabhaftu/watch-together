import { useEffect, useState } from 'react';

export type ConnectionStatus = 'checking' | 'reachable' | 'limited' | 'unreachable';

export function useConnectionStatus(check: number): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>('checking');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    setStatus('checking');
    void (async () => {
      try {
        const response = await fetch('/api/status', { cache: 'no-store', signal: controller.signal });
        const payload: unknown = await response.json();
        const reachable = response.ok && typeof payload === 'object' && payload !== null &&
          'api' in payload && payload.api === 'online';
        if (active) setStatus(!reachable ? 'unreachable'
          : typeof payload === 'object' && payload !== null && 'database' in payload && payload.database === 'ready'
            ? 'reachable' : 'limited');
      } catch {
        if (active) setStatus('unreachable');
      } finally {
        window.clearTimeout(timeout);
      }
    })();
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [check]);

  return status;
}
