'use client';

import {
  ACCOUNT_SESSIONS_PAGE_LIMIT,
  type AccountSessionSummary,
} from '../../../../../packages/contracts/account-sessions';
import { useAccountSessions } from './use-account-sessions';

type AccountSessionsPanelProps = {
  onSessionExpired(): void;
};

function formatSessionTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function revokePrompt(session: AccountSessionSummary): string {
  return `Sign out the session started ${formatSessionTime(session.createdAt)}? That browser will need to sign in again.`;
}

export function AccountSessionsPanel({ onSessionExpired }: AccountSessionsPanelProps) {
  const sessions = useAccountSessions(onSessionExpired);
  const hasOtherSessions = sessions.hasMore || sessions.sessions.some((session) => !session.isCurrent);

  function confirmRevokeOthers() {
    if (window.confirm('Sign out every other active session? This browser will stay signed in.')) {
      void sessions.revokeOthers();
    }
  }

  function confirmRevoke(session: AccountSessionSummary) {
    if (window.confirm(revokePrompt(session))) void sessions.revokeSession(session);
  }

  return (
    <section className="account-sessions-panel" aria-labelledby="account-sessions-title" aria-busy={sessions.loading}>
      <header className="account-sessions-heading">
        <div>
          <h2 id="account-sessions-title">Signed-in sessions</h2>
        </div>
        <button
          className="text-button"
          type="button"
          onClick={() => void sessions.load()}
          disabled={sessions.loading || sessions.busyAction !== null}
        >
          {sessions.loading ? 'Loading…' : 'Refresh'}
        </button>
      </header>
      <p className="account-sessions-description">Sign out of sessions you no longer use.</p>

      {sessions.loading ? (
        <p className="auth-status" role="status">
          Loading active sessions…
        </p>
      ) : null}
      {sessions.error ? (
        <p className="form-message form-message-error" role="alert">
          {sessions.error}
        </p>
      ) : null}
      {sessions.notice ? (
        <p className="form-message" role="status">
          {sessions.notice}
        </p>
      ) : null}

      {!sessions.loading && sessions.sessions.length === 0 && !sessions.error ? (
        <p className="account-sessions-empty">No active sessions found. Refresh to check again.</p>
      ) : null}

      {sessions.sessions.length > 0 ? (
        <ol className="account-sessions-list">
          {sessions.sessions.map((session) => (
            <li className="account-session-row" key={session.id}>
              <div className="account-session-copy">
                <div className="account-session-title">
                  <strong>{session.isCurrent ? 'This browser' : 'Another sign-in'}</strong>
                  {session.isCurrent ? <span className="account-session-current">Current</span> : null}
                </div>
                <p>Signed in {formatSessionTime(session.createdAt)}</p>
                <p>Expires {formatSessionTime(session.expiresAt)}</p>
              </div>
              {!session.isCurrent ? (
                <button
                  className="button-secondary account-session-revoke"
                  type="button"
                  onClick={() => confirmRevoke(session)}
                  disabled={sessions.loading || sessions.busyAction !== null}
                  aria-label={`Revoke session started ${formatSessionTime(session.createdAt)}`}
                >
                  {sessions.busyAction === session.id ? 'Revoking…' : 'Revoke session'}
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}

      {sessions.hasMore ? (
        <p className="field-hint">
          Only this session and up to {ACCOUNT_SESSIONS_PAGE_LIMIT - 1} other recent sessions appear here. Signing out
          of all other sessions includes older ones too.
        </p>
      ) : null}
      <button
        className="button-secondary"
        type="button"
        onClick={confirmRevokeOthers}
        disabled={!hasOtherSessions || sessions.loading || sessions.busyAction !== null}
      >
        {sessions.busyAction === 'others' ? 'Signing out other sessions…' : 'Sign out all other sessions'}
      </button>
    </section>
  );
}
