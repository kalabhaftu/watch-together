import { useDesktopRoomInvitations } from './useDesktopRoomInvitations';
import { DesktopRoomPasswordPrompt } from './DesktopRoomPasswordPrompt';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function DesktopRoomInvitations({ onOpenRoom }: { onOpenRoom(roomId: string): void }) {
  const invitations = useDesktopRoomInvitations();

  return (
    <section className="room-invitation-inbox" aria-labelledby="room-invitations-title" aria-busy={invitations.refreshing}>
      <div className="room-invitation-heading">
        <div>
          <p className="eyebrow">You were invited</p>
          <h2 id="room-invitations-title">Room invitations <span>{invitations.invitations.length}</span></h2>
        </div>
        <button className="text-button" type="button" onClick={() => void invitations.refresh(false)} disabled={invitations.refreshing || invitations.action !== null}>
          {invitations.refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {invitations.state === 'loading' ? <p className="loading-inline" role="status">Checking for invitations…</p> : null}
      {invitations.state === 'signed-out' ? <p className="empty-inline" role="status">Your session ended. Sign in again to view invitations.</p> : null}
      {invitations.state === 'unavailable' ? (
        <div className="room-invitation-empty" role="status">
          <p>{invitations.error || 'Room invitations are unavailable.'}</p>
          <button className="secondary-button" type="button" onClick={() => void invitations.refresh(true)}>Try again</button>
        </div>
      ) : null}
      {invitations.state === 'ready' && invitations.invitations.length === 0 ? (
        <p className="empty-inline">You have no pending room invitations.</p>
      ) : null}
      {invitations.invitations.length > 0 ? (
        <ul className="room-invitation-list">
          {invitations.invitations.map((invitation) => (
            <li key={invitation.id} className="room-invitation-item">
              <span className="room-invitation-art" aria-hidden="true">{Array.from(invitation.roomName)[0]?.toUpperCase() ?? 'W'}</span>
              <span className="room-invitation-copy">
                <strong>{invitation.roomName}</strong>
                <small>Invited by {invitation.inviter.displayName} (@{invitation.inviter.username})</small>
                <small>Expires {formatDate(invitation.expiresAt)}</small>
                {invitation.passwordProtected ? <small>This room requires a password to join.</small> : null}
                {invitation.roomLocked ? (
                  <small className="room-invitation-locked-note">
                    This room is locked. You can accept after the owner unlocks it.
                  </small>
                ) : null}
              </span>
              <div className={`room-invitation-actions${invitations.passwordPromptId === invitation.id ? ' is-password-prompt' : ''}`}>
                {invitations.passwordPromptId === invitation.id ? (
                  <DesktopRoomPasswordPrompt
                    inputId={`desktop-invitation-password-${invitation.id}`}
                    disabled={invitations.action !== null || invitation.roomLocked}
                    submitLabel={invitations.action === `${invitation.id}:accept` ? 'Checking password…' : 'Join room'}
                    onSubmit={(password) => invitations.accept(invitation, password).then((roomId) => { if (roomId) onOpenRoom(roomId); })}
                  />
                ) : (
                  <button
                    className="primary-button"
                    type="button"
                    disabled={invitations.action !== null || invitation.roomLocked}
                    onClick={() => void invitations.accept(invitation).then((roomId) => { if (roomId) onOpenRoom(roomId); })}
                  >
                    {invitations.action === `${invitation.id}:accept` ? 'Joining…' : 'Accept'}
                  </button>
                )}
                <button
                  className="text-button"
                  type="button"
                  disabled={invitations.action !== null}
                  onClick={() => void invitations.decline(invitation)}
                >
                  {invitations.action === `${invitation.id}:decline` ? 'Declining…' : 'Decline'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {invitations.error && invitations.state === 'ready' ? <p className="desktop-notification-error" role="alert">{invitations.error}</p> : null}
      {invitations.notice ? <p className="desktop-notification-feedback" role="status">{invitations.notice}</p> : null}
    </section>
  );
}
