import { invoke } from '@tauri-apps/api/core';
import { HugeiconsIcon } from '@hugeicons/react';
import { Refresh01Icon } from '@hugeicons/core-free-icons';
import { useCallback, useEffect, useState } from 'react';

type Page = 'overview' | 'about';
type LoadState = 'loading' | 'ready' | 'unavailable';

export default function App() {
  const [page, setPage] = useState<Page>('overview');
  const [runtime, setRuntime] = useState<string>('');
  const [runtimeState, setRuntimeState] = useState<LoadState>('loading');

  const loadRuntime = useCallback(async () => {
    setRuntimeState('loading');
    try {
      const details = await invoke<string>('desktop_runtime_info');
      setRuntime(details);
      setRuntimeState('ready');
    } catch {
      setRuntime('');
      setRuntimeState('unavailable');
    }
  }, []);

  useEffect(() => {
    void loadRuntime();
  }, [loadRuntime]);

  return (
    <div className="desktop-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <button className="brand" onClick={() => setPage('overview')} type="button">
          <span className="brand-mark" aria-hidden="true">W</span>
          <span>Watch</span>
        </button>

        <p className="nav-label">Workspace</p>
        <nav className="navigation">
          <button
            aria-current={page === 'overview' ? 'page' : undefined}
            className={`nav-item${page === 'overview' ? ' nav-item-active' : ''}`}
            onClick={() => setPage('overview')}
            type="button"
          >
            <span className="nav-indicator" aria-hidden="true" />
            Overview
          </button>
          <button
            aria-current={page === 'about' ? 'page' : undefined}
            className={`nav-item${page === 'about' ? ' nav-item-active' : ''}`}
            onClick={() => setPage('about')}
            type="button"
          >
            <span className="nav-indicator" aria-hidden="true" />
            About this app
          </button>
        </nav>

        <div className="sidebar-footer">
          <span className="status-light" aria-hidden="true" />
          <span>Desktop shell</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <div>
            <p className="eyebrow">Watch for Windows</p>
            <p className="header-context">A locally packaged desktop client</p>
          </div>
          <span className="version-chip">Early development</span>
        </header>

        {page === 'overview' ? (
          <section className="content-column" aria-labelledby="page-title">
            <div className="hero-card">
              <p className="eyebrow">Your space for movie night</p>
              <h1 id="page-title">Good stories are<br />better together.</h1>
              <p className="hero-copy">
                This is an independent Windows application. Shared accounts and rooms are being
                built in the common API before they are connected here.
              </p>
              <div className="build-note" role="status">
                <span className="note-marker" aria-hidden="true" />
                <span>Rooms and playback are not connected in this build.</span>
              </div>
            </div>

            <section className="runtime-card" aria-labelledby="runtime-title">
              <div className="runtime-copy">
                <p className="eyebrow">Native integration</p>
                <h2 id="runtime-title">Desktop runtime</h2>
                {runtimeState === 'ready' ? (
                  <p className="runtime-value">{runtime}</p>
                ) : runtimeState === 'loading' ? (
                  <p className="runtime-description" role="status">Reading local app details…</p>
                ) : (
                  <p className="runtime-description" role="status">
                    Open this screen in the packaged desktop app to read native runtime details.
                  </p>
                )}
              </div>
              <button className="secondary-button" onClick={() => void loadRuntime()} type="button">
                Refresh details
                <HugeiconsIcon icon={Refresh01Icon} size={15} color="currentColor" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </section>
          </section>
        ) : (
          <section className="content-column" aria-labelledby="page-title">
            <div className="about-card">
              <p className="eyebrow">About Watch</p>
              <h1 id="page-title">Made to feel at home on your PC.</h1>
              <p className="hero-copy">
                The desktop client has its own React interface and Rust host. It will use the same
                account and room services as the web app when those services are ready.
              </p>
              <dl className="detail-list">
                <div>
                  <dt>Application</dt>
                  <dd>Watch Desktop</dd>
                </div>
                <div>
                  <dt>Runtime</dt>
                  <dd>{runtimeState === 'ready' ? runtime : 'Not available in browser preview'}</dd>
                </div>
                <div>
                  <dt>Rooms</dt>
                  <dd>Not connected yet</dd>
                </div>
              </dl>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
