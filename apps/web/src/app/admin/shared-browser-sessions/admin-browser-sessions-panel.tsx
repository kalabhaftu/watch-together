'use client';

import Link from 'next/link';
import { useViewer } from '../../viewer';
import { AdminBrowserSessionItem } from './admin-browser-session-item';
import { useAdminBrowserSessions } from './use-admin-browser-sessions';

export function AdminBrowserSessionsPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Fshared-browser-sessions">Sign in</Link></p>;
  return <SessionsForViewer key={viewer.id} />;
}

function SessionsForViewer() {
  const state = useAdminBrowserSessions();
  return (
    <section aria-label="Shared-browser administration">
      <Link className="button-secondary" href="/admin">Administration overview</Link>{' '}
      <button className="button-secondary" type="button"
        disabled={state.status === 'loading' || state.terminating !== null} onClick={() => void state.refresh()}>
        Refresh
      </button>
      {state.status === 'loading' ? <p role="status">Loading sessions…</p> : null}
      {state.status === 'signed-out' ? (
        <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Fshared-browser-sessions">Sign in</Link></p>
      ) : null}
      {state.status === 'denied' ? <p role="status">Shared-browser administration is restricted.</p> : null}
      {state.status === 'unavailable' ? <p role="alert">Shared-browser sessions could not be loaded. Try refreshing.</p> : null}
      {state.status === 'ready' ? (
        <>
          <p>Showing up to 100 recently updated active sessions.</p>
          {!state.items.length ? <p role="status">No active shared-browser sessions.</p> : (
            <ul aria-label="Active shared-browser sessions">
              {state.items.map((item) => (
                <AdminBrowserSessionItem key={item.sessionId} item={item}
                  disabled={state.terminating !== null || state.needsRefresh}
                  terminating={state.terminating === item.sessionId}
                  onTerminate={(reason) => state.terminate(item.sessionId, reason)} />
              ))}
            </ul>
          )}
        </>
      ) : null}
      {state.error ? <p role="alert" className="form-message form-message-error">{state.error}</p> : null}
      {state.notice ? <p role="status" className="auth-status">{state.notice}</p> : null}
    </section>
  );
}
