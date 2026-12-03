import { ACCOUNT_SESSIONS_PAGE_LIMIT, type AccountSessionSummary } from '../../../packages/contracts/account-sessions';
import { useDesktopAccountSessions } from './useDesktopAccountSessions';

type DesktopAccountSessionsPanelProps = {
  onSessionExpired(): void;
};

function formatSessionTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function revokePrompt(session: AccountSessionSummary): string {
  return `Sign out the session started ${formatSessionTime(session.createdAt)}? That device will need to sign in again.`;
}

export function DesktopAccountSessionsPanel({ onSessionExpired }: DesktopAccountSessionsPanelProps) {
  const state = useDesktopAccountSessions({ onSessionExpired });
  const hasOtherSessions = state.hasMore || state.sessions.some((session) => !session.isCurrent);

  function confirmRevokeOthers() {
    if (window.confirm('Sign out every other active session? This desktop app will stay signed in.')) {
      void state.revokeOthers();
    }
  }

  function confirmRevoke(session: AccountSessionSummary) {
    if (window.confirm(revokePrompt(session))) void state.revokeSession(session);
  }

  return (
    <section className="desktop-account-sessions" aria-labelledby="desktop-account-sessions-title" aria-busy={state.loading}>
      <header className="desktop-account-sessions-heading">
        <div>
          <p className="eyebrow">Security</p>
          <h3 id="desktop-account-sessions-title">Signed-in sessions</h3>
        </div>
        <button className="text-button" type="button" onClick={() => void state.load()} disabled={state.loading || state.busyAction !== null}>
          {state.loading ? 'Loading…' : 'Refresh'}
        </button>
      </header>
      <p className="desktop-account-sessions-description">Review active sign-ins and revoke sessions you no longer use. The app shows sign-in and expiry times without guessing device or location details.</p>

      {state.loading ? <p className="desktop-account-sessions-status" role="status">Loading active sessions…</p> : null}
      {state.error ? <p className="desktop-account-sessions-error" role="alert">{state.error}</p> : null}
      {state.notice ? <p className="desktop-account-sessions-status" role="status">{state.notice}</p> : null}

      {!state.loading && state.sessions.length === 0 && !state.error ? (
        <p className="desktop-account-sessions-empty">No active sessions were returned. Refresh to check again.</p>
      ) : null}

      {state.sessions.length > 0 ? (
        <ol className="desktop-account-sessions-list">
          {state.sessions.map((session) => (
            <li className="desktop-account-session-row" key={session.id}>
              <div className="desktop-account-session-copy">
                <div className="desktop-account-session-title">
                  <strong>{session.isCurrent ? 'This desktop app' : 'Another sign-in'}</strong>
                  {session.isCurrent ? <span className="desktop-account-session-current">Current</span> : null}
                </div>
                <p>Signed in {formatSessionTime(session.createdAt)}</p>
                <p>Expires {formatSessionTime(session.expiresAt)}</p>
              </div>
              {!session.isCurrent ? (
                <button
                  className="secondary-button desktop-account-session-revoke"
                  type="button"
                  onClick={() => confirmRevoke(session)}
                  disabled={state.loading || state.busyAction !== null}
                  aria-label={`Revoke session started ${formatSessionTime(session.createdAt)}`}
                >
                  {state.busyAction === session.id ? 'Revoking…' : 'Revoke session'}
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}

      {state.hasMore ? <p className="field-hint">The list includes the current session plus up to {ACCOUNT_SESSIONS_PAGE_LIMIT - 1} other recent sessions. The action below also revokes older sessions outside this list.</p> : null}
      <button className="secondary-button" type="button" onClick={confirmRevokeOthers} disabled={!hasOtherSessions || state.loading || state.busyAction !== null}>
        {state.busyAction === 'others' ? 'Revoking other sessions…' : 'Sign out all other sessions'}
      </button>
    </section>
  );
}
