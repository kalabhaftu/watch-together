import { useState, type FormEvent } from 'react';
import type { Invite, RoomDetail } from './desktop-contracts';
import { readDesktopRoomInviteOptions, type DesktopRoomInviteOptions } from './desktop-room-invite-options';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

type DesktopRoomInviteCreationProps = {
  room: RoomDetail;
  action: string | null;
  disabled: boolean;
  createdInvite: (Invite & { allowGuests?: boolean }) | null;
  copyState: 'idle' | 'copied' | 'failed';
  onCreateInvite(options: DesktopRoomInviteOptions): void;
  onCopyInvite(format?: 'code' | 'link'): void;
};

export function DesktopRoomInviteCreation({
  room,
  action,
  disabled,
  createdInvite,
  copyState,
  onCreateInvite,
  onCopyInvite,
}: DesktopRoomInviteCreationProps) {
  const [allowGuests, setAllowGuests] = useState(true);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || room.locked) return;
    const options = readDesktopRoomInviteOptions(event.currentTarget);
    if (!options) return;
    onCreateInvite(options);
  }
  return (
    <article className="invite-card">
      <div className="card-heading"><h2>Invite to room</h2></div>
      <p className="card-description">{room.locked ? 'Unlock the room before creating invitations.' : 'Set how long the private code works and how many times it can be used.'}</p>
      <form className="desktop-room-invite-form" onSubmit={submit}>
        <label className="field-label" htmlFor="desktop-invite-expiry">Expires in minutes</label>
        <input id="desktop-invite-expiry" name="expiresInMinutes" type="number" min={1} max={10080} step={1}
          defaultValue={1440} required disabled={disabled || room.locked} aria-describedby="desktop-invite-expiry-hint" />
        <span className="field-hint" id="desktop-invite-expiry-hint">1 to 10,080 minutes (7 days)</span>
        <label className="field-label" htmlFor="desktop-invite-uses">Maximum uses</label>
        <input id="desktop-invite-uses" name="maxUses" type="number" min={1} max={50} step={1}
          defaultValue={5} required disabled={disabled || room.locked} aria-describedby="desktop-invite-uses-hint" />
        <span className="field-hint" id="desktop-invite-uses-hint">1 to 50 uses</span>
        <label className="field-label desktop-room-invite-guest">
          <input name="allowGuests" type="checkbox" checked={allowGuests} disabled={disabled || room.locked}
            onChange={(event) => setAllowGuests(event.currentTarget.checked)} />
          Allow guests to watch without an account
        </label>
        {allowGuests && <p className="field-hint">Anyone with this link can join as a guest while it remains valid.</p>}
          <button className="primary-button full-width" type="submit" disabled={disabled || room.locked}>{action === 'invite' ? 'Creating invite…' : createdInvite ? 'Create another code' : 'Create and copy code'}</button>
      </form>
      {createdInvite && (
        <div className="created-invite" aria-live="polite">
          <p className="invite-expiry">Expires {formatDate(createdInvite.expiresAt)} · {createdInvite.maxUses} uses</p>
          {createdInvite.allowGuests !== undefined && <p className="field-hint">
            {createdInvite.allowGuests ? 'Guest access enabled for this link.' : 'Account required for this link.'}
          </p>}
          <label className="field-label" htmlFor="created-invite-code">Invite code</label>
          <input id="created-invite-code" readOnly value={new URL(createdInvite.inviteUrl).hash.replace(/^#(?:invite=)?/, '')}
            onFocus={event => event.currentTarget.select()} />
          <label className="field-label" htmlFor="created-invite-url">Invite link</label>
          <input id="created-invite-url" className="invite-url" readOnly value={createdInvite.inviteUrl} onFocus={(event) => event.currentTarget.select()} />
          <button className="secondary-button full-width" type="button" onClick={() => onCopyInvite('code')} disabled={disabled}>Copy code</button>
          <button className="secondary-button full-width" type="button" onClick={() => onCopyInvite('link')} disabled={disabled}>Copy link</button>
          {copyState === 'copied' && <p className="field-hint" role="status">Copied to clipboard.</p>}
          {copyState === 'failed' && <p className="field-hint" role="status">Copy was unavailable. Select the link above and copy it.</p>}
        </div>
      )}
    </article>
  );
}
