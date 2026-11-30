'use client';

import { useCallback, useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Refresh01Icon } from '@hugeicons/core-free-icons';

type ApiStatus = 'checking' | 'online' | 'offline';
type StatusPayload = { status: 'online' | 'offline'; checkedAt: string };

export default function HomePage() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const checkApi = useCallback(async () => {
    setChecking(true);
    try {
      const response = await fetch('/api/status', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8_000),
      });
      const payload: unknown = await response.json();
      if (
        typeof payload !== 'object' || payload === null ||
        !('status' in payload) || !('checkedAt' in payload) ||
        (payload.status !== 'online' && payload.status !== 'offline') ||
        typeof payload.checkedAt !== 'string'
      ) {
        throw new Error('Unexpected status response');
      }
      const result = payload as StatusPayload;
      setApiStatus(response.ok ? result.status : 'offline');
      setCheckedAt(result.checkedAt);
    } catch {
      setApiStatus('offline');
      setCheckedAt(new Date().toISOString());
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkApi();
    const timer = window.setInterval(() => void checkApi(), 30_000);
    return () => window.clearInterval(timer);
  }, [checkApi]);

  const statusLabel = apiStatus === 'online'
    ? 'Connected'
    : apiStatus === 'offline'
      ? 'Unavailable'
      : 'Checking';

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Watch home">
          <img src="/mark.svg" width="36" height="36" alt="" />
          <span>watch</span>
        </a>
        <span className="topbar-note">A shared screen, wherever you are</span>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow"><span className="eyebrow-line" />A place for movie night</p>
        <h1 id="hero-title">Good stories<br />bring us <span>together.</span></h1>
        <p className="intro">
          Watch is taking shape as a private place to share a screen and spend time together.
          We’re laying the groundwork now.
        </p>

        <section className="status-card" aria-labelledby="status-title">
          <div className="status-copy">
            <p className="status-kicker">Development status</p>
            <h2 id="status-title">Backend connection</h2>
            <p className="status-description">
              This checks whether the Watch API is responding. Rooms and playback are still in development.
            </p>
          </div>

          <div className="status-row">
            <p className={`status-indicator status-${apiStatus}`} role="status" aria-live="polite">
              <span className="status-dot" aria-hidden="true" />
              {apiStatus === 'checking' ? 'Checking API' : apiStatus === 'online' ? 'API is responding' : 'API is unavailable'}
            </p>
            <button className="retry-button" type="button" onClick={() => void checkApi()} disabled={checking}>
              {checking ? 'Checking…' : 'Check again'}
              <HugeiconsIcon icon={Refresh01Icon} size={16} color="currentColor" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>

          <div className="status-footer">
            <span>Service status</span>
            <span className={`status-badge badge-${apiStatus}`}>
              <span className="badge-dot" aria-hidden="true" />{statusLabel}
            </span>
            <span className="last-checked">
              {checkedAt ? `Last checked ${new Date(checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Waiting for first check'}
            </span>
          </div>
        </section>
      </section>

      <footer className="footer">
        <span>Watch together, at your own pace.</span>
        <span>Early development · 2026</span>
      </footer>
    </main>
  );
}
