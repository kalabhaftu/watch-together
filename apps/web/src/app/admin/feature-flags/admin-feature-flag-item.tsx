'use client';

import { useState, type FormEvent } from 'react';
import { readAdminFeatureFlagUpdate, type AdminFeatureFlag } from '../../../../../../packages/contracts/admin-feature-flags';

export function AdminFeatureFlagItem({ flag, disabled, updating, onChange }: {
  flag: AdminFeatureFlag;
  disabled: boolean;
  updating: boolean;
  onChange(reason: string): Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const input = readAdminFeatureFlagUpdate({ enabled: !flag.enabled, expectedRevision: flag.revision, reason });
  const label = flag.key === 'room_creation' ? 'Room creation' : 'Media-library upload sessions';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !input) return;
    await onChange(input.reason);
    setConfirming(false);
    setReason('');
  }

  return (
    <li>
      <h2>{label}</h2>
      <p>{flag.enabled ? 'Enabled' : 'Disabled'}</p>
      {flag.key === 'media_uploads' ? (
        <p className="fine-print">Controls new media-library upload sessions. Existing upload sessions continue. Profile photos, message attachments, and subtitles are unaffected.</p>
      ) : null}
      {confirming ? (
        <form onSubmit={(event) => void submit(event)}>
          <p>Confirm {flag.enabled ? 'disabling' : 'enabling'} {flag.key === 'media_uploads' ? 'new media-library upload sessions' : 'room creation'} for the platform.</p>
          <label>
            Audit reason
            <input value={reason} onChange={(event) => setReason(event.target.value)}
              minLength={8} maxLength={240} disabled={disabled} required />
          </label>
          <button className="button-secondary" type="submit" disabled={disabled || !input}>
            {updating ? 'Updating…' : `${flag.enabled ? 'Disable' : 'Enable'} ${label.toLowerCase()}`}
          </button>{' '}
          <button className="button-secondary" type="button" disabled={disabled} onClick={() => {
            setConfirming(false); setReason('');
          }}>Cancel</button>
        </form>
      ) : (
        <button className="button-secondary" type="button" disabled={disabled} onClick={() => setConfirming(true)}>
          {flag.enabled ? 'Disable' : 'Enable'} {label.toLowerCase()}
        </button>
      )}
    </li>
  );
}
