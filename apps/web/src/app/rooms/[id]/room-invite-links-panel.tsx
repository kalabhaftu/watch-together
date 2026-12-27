'use client';
import { ThemeSelect } from '../../ui/theme-select';


import { useState, type FormEvent } from 'react';
import { CopyValueField } from '../../ui/copy-value-field';
import { readInviteToken } from '../../join/invite-link';
import type { RoomInvite } from '../../room-contracts';

type RoomInviteLinksPanelProps = {
  canCreate: boolean;
  locked: boolean;
  busy: boolean;
  invite: RoomInvite | null;
  expiryMinutes: string;
  maxUses: string;
  copied: boolean | null;
  onExpiryMinutesChange: (value: string) => void;
  onMaxUsesChange: (value: string) => void;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onEnsure: () => void;
  onCopy: () => void;
  onCopyLink: () => void;
};

const expiryPresets = [
  { minutes: '60', label: 'In 1 hour' },
  { minutes: '1440', label: 'In 1 day' },
  { minutes: '10080', label: 'In 7 days' },
];
const usePresets = ['1', '5', '10', '50'];

function formatDate(value: string) {
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function RoomInviteLinksPanel({
  canCreate,
  locked,
  busy,
  invite,
  expiryMinutes,
  maxUses,
  copied,
  onExpiryMinutesChange,
  onMaxUsesChange,
  onCreate,
  onEnsure,
  onCopy,
  onCopyLink,
}: RoomInviteLinksPanelProps) {
  const [customExpiry, setCustomExpiry] = useState(
    () => !expiryPresets.some((preset) => preset.minutes === expiryMinutes),
  );
  const [customUses, setCustomUses] = useState(() => !usePresets.includes(maxUses));

  return (
    <section className="room-invite-section" aria-labelledby="invite-title">
      <h3 id="invite-title">Invite people</h3>
      {canCreate && !invite && (
        <p className="fine-print" role="status">
          {busy ? 'Creating invitation link…' : (
            <button className="button-secondary" type="button" onClick={onEnsure}>Create invitation link</button>
          )}
        </p>
      )}
      {invite ? (
        <div className="invite-result">
          <p>
            Invitation expires {formatDate(invite.expiresAt)} ·{' '}
            {invite.maxUses === null ? 'no use limit' : `${invite.maxUses} ${invite.maxUses === 1 ? 'use' : 'uses'}`}
          </p>
          <CopyValueField id="inviteLink" label="Invitation link"
            value={new URL(invite.inviteUrl, window.location.origin).toString()} onCopy={onCopyLink} />
          <CopyValueField id="inviteCode" label="Private invitation code"
            value={readInviteToken(invite.inviteUrl, window.location.origin) ?? ''} onCopy={onCopy} />
          {copied === false ? <p role="status">Copy failed. Select the code or link above and copy it manually.</p> : null}
          {copied === true ? <p role="status">Copied to clipboard.</p> : null}

        </div>
      ) : null}
      {canCreate ? (
        <details className="invite-settings"><summary>Link settings</summary>
        <form className="room-invite-form" onSubmit={onCreate}>
          <p className="fine-print">Creating a new link leaves existing links active.</p>
          <div className="invite-options">
            <div className="form-field">
              <label htmlFor="inviteExpiry">Link expires</label>
              <ThemeSelect
                id="inviteExpiry"
                value={customExpiry ? 'custom' : expiryMinutes}
                disabled={busy}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setCustomExpiry(value === 'custom');
                  if (value !== 'custom') onExpiryMinutesChange(value);
                }}
              >
                {expiryPresets.map(({ minutes, label }) => (
                  <option key={minutes} value={minutes}>
                    {label}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </ThemeSelect>
              {customExpiry && (
                <>
                  <label htmlFor="inviteExpiryMinutes">Minutes until expiry</label>
                  <input
                    id="inviteExpiryMinutes"
                    type="number"
                    inputMode="numeric"
                    min={5}
                    max={10080}
                    step={1}
                    required
                    disabled={busy}
                    value={expiryMinutes}
                    onChange={(event) => onExpiryMinutesChange(event.currentTarget.value)}
                    aria-describedby="inviteExpiryHint"
                  />
                  <span className="field-hint" id="inviteExpiryHint">
                    5 to 10,080 minutes (7 days)
                  </span>
                </>
              )}
            </div>
            <div className="form-field">
              <label htmlFor="inviteUses">Maximum uses</label>
              <ThemeSelect
                id="inviteUses"
                value={customUses ? 'custom' : maxUses}
                disabled={busy}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setCustomUses(value === 'custom');
                  if (value !== 'custom') onMaxUsesChange(value);
                }}
              >
                {usePresets.map((uses) => (
                  <option key={uses} value={uses}>
                    {uses === '1' ? '1 use' : `${uses} uses`}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </ThemeSelect>
              {customUses && (
                <>
                  <label htmlFor="inviteUseCount">Number of uses</label>
                  <input
                    id="inviteUseCount"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    step={1}
                    required
                    disabled={busy}
                    value={maxUses}
                    onChange={(event) => onMaxUsesChange(event.currentTarget.value)}
                    aria-describedby="inviteUsesHint"
                  />
                  <span className="field-hint" id="inviteUsesHint">
                    1 to 50 uses
                  </span>
                </>
              )}
            </div>
          </div>
          <label className="invite-guest-option">
            <input name="allowGuests" type="checkbox" defaultChecked disabled={busy} />
            <span>Allow guests to watch without an account</span>
          </label>
          <button className="button-primary" type="submit" disabled={busy}>
            {busy ? 'Creating link…' : 'Create new link'}
          </button>
        </form>
        </details>
      ) : locked ? (
        <p className="fine-print">
          Unlock the room to create invitations. Existing invitations can be used again after you unlock it.
        </p>
      ) : (
        <p className="fine-print">Only the room owner can create invitations.</p>
      )}

    </section>
  );
}
