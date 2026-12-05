'use client';

import { useCallback, useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Refresh01Icon } from '@hugeicons/core-free-icons';
import { HomeOnlineFriendsPreview } from './friends/home-online-friends-preview';
import { NotificationNavLink } from './notifications/notification-nav-link';
import { HomeRecentHistory } from './watch-history/home-recent-history';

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

export default function HomePage() {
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

  const apiLabel = apiStatus === 'online' ? 'Online' : apiStatus === 'offline' ? 'Offline' : 'Checking';
  const databaseLabel = databaseStatus === 'ready'
    ? 'Ready'
    : databaseStatus === 'unavailable'
      ? 'Unavailable'
      : databaseStatus === 'unknown'
        ? 'Not checked'
        : 'Checking';

  const databaseDescription = databaseStatus === 'ready'
    ? 'The API can reach its database.'
    : databaseStatus === 'unavailable'
      ? 'The API is online, but persistent data is unavailable until the database is ready.'
      : databaseStatus === 'unknown'
        ? 'No database result is available because the API could not be reached.'
        : 'Checking whether the API can reach its database.';

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Watch home">
          <img src="/mark.svg" width="36" height="36" alt="" />
          <span>watch</span>
        </a>
        <nav className="account-nav" aria-label="Account actions">
          <a href="/discover">Discover</a>
          <a href="/rooms">Rooms</a>
          <a href="/watchlist">Watchlist</a>
          <a href="/media-library">Media library</a>
          <a href="/watch-history">History</a>
          <a href="/friends">Friends</a>
          <a href="/messages">Messages</a>
          <NotificationNavLink />
          <a href="/login">Sign in</a>
          <a className="account-create-link" href="/register">Create account</a>
        </nav>
      </header>

      <div className="home-grid">
        <section className="hero" aria-labelledby="hero-title">
          <p className="eyebrow"><span className="eyebrow-line" />A place for movie night</p>
          <h1 id="hero-title">Good stories<br />bring us <span>together.</span></h1>
          <p className="intro">
            We’re building a private place to share a screen and spend time together, even when the connection is not perfect.
          </p>
          <p className="build-note">
            Source now includes private rooms, plain-text chat, shared playback, friends, and room presence. Database-backed behavior is still being verified.
          </p>
          <div className="platform-note" aria-label="Development order">
            <span className="platform-current">Web first</span>
            <span className="platform-separator" aria-hidden="true" />
            <span>Desktop and Android follow</span>
          </div>
        </section>

        <section className="status-card" aria-labelledby="status-title">
          <div className="status-heading">
            <div>
              <p className="status-kicker">Live checks · refresh every 30 seconds</p>
              <h2 id="status-title">Service health</h2>
            </div>
            <span className={`overall-badge overall-${apiStatus}`} role="status" aria-live="polite">
              <span className="badge-dot" aria-hidden="true" />
              {apiStatus === 'checking' ? 'Checking' : apiStatus === 'online' ? 'API online' : 'API offline'}
            </span>
          </div>

          <div className="service-list">
            <article className="service-row">
              <div className="service-copy">
                <h3>Application API</h3>
                <p>{apiStatus === 'online' ? 'The app service is responding.' : apiStatus === 'offline' ? 'The app service could not be reached from this page.' : 'Checking whether the app service is responding.'}</p>
              </div>
              <span className={`service-state state-${apiStatus}`}>
                <span className="badge-dot" aria-hidden="true" />{apiLabel}
              </span>
            </article>
            <article className="service-row">
              <div className="service-copy">
                <h3>Database</h3>
                <p>{databaseDescription}</p>
              </div>
              <span className={`service-state state-${databaseStatus}`}>
                <span className="badge-dot" aria-hidden="true" />{databaseLabel}
              </span>
            </article>
          </div>

          <div className="status-footer">
            <span className="last-checked" aria-live="polite">{formatTime(checkedAt)}</span>
            <button className="retry-button" type="button" onClick={() => void checkServices()} disabled={checking}>
              {checking ? 'Checking…' : 'Check again'}
              <HugeiconsIcon icon={Refresh01Icon} size={16} color="currentColor" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      <HomeRecentHistory />
      <HomeOnlineFriendsPreview />

      <footer className="footer">
        <span>Watch together, at your own pace.</span>
        <span>Made for closer hangouts and slower connections.</span>
      </footer>
    </main>
  );
}
