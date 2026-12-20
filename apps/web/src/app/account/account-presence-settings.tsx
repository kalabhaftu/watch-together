'use client';

import { useState } from 'react';
import { AuthRequestError, authRequest, readAccountSettings } from '../auth-client';

export function AccountPresenceSettings({
  initialVisibility,
  onSessionExpired,
}: {
  initialVisibility: boolean;
  onSessionExpired(): void;
}) {
  const [showPresenceToFriends, setShowPresenceToFriends] = useState(initialVisibility);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function updateVisibility(showToFriends: boolean) {
    if (saving || showToFriends === showPresenceToFriends) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await authRequest('settings', 'PATCH', { showPresenceToFriends: showToFriends });
      const settings = readAccountSettings(result);
      if (!settings) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setShowPresenceToFriends(settings.showPresenceToFriends);
      setMessage('Presence visibility updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        onSessionExpired();
        return;
      }
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not update this setting. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="account-edit-form" aria-labelledby="presence-privacy-title">
      <h3 id="presence-privacy-title">Presence privacy</h3>
      <div className="form-field">
        <div className="presence-toggle-row">
          <input
            className="presence-toggle-checkbox"
            id="showPresenceToFriends"
            type="checkbox"
            checked={showPresenceToFriends}
            disabled={saving}
            aria-describedby="showPresenceToFriendsHint"
            onChange={(event) => void updateVisibility(event.currentTarget.checked)}
          />
          <label htmlFor="showPresenceToFriends">Show when I’m online</label>
        </div>
        <span className="field-hint" id="showPresenceToFriendsHint">
          When off, your friends and room members can’t see your online status, last active time or custom status.
        </span>
      </div>
      {message ? (
        <p
          className={message === 'Presence visibility updated.' ? 'form-message' : 'form-message form-message-error'}
          role={message === 'Presence visibility updated.' ? 'status' : 'alert'}
        >
          {message}
        </p>
      ) : null}
      {saving ? (
        <p className="fine-print" role="status">
          Saving presence setting…
        </p>
      ) : null}
    </section>
  );
}
