'use client';

import { useEffect, useState } from 'react';
import { readDiscoveryPrivacy } from '../../../../../packages/contracts/discovery-privacy';
import { AuthRequestError, authRequest } from '../auth-client';

export function AccountDiscoveryPrivacy({ onSessionExpired }: { onSessionExpired(): void }) {
  const [findable, setFindable] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setFailed(false);
      setMessage('');
      try {
        const privacy = readDiscoveryPrivacy(await authRequest('discovery-privacy', 'GET'));
        if (!privacy) throw new AuthRequestError('The account service returned an unexpected response.', 502);
        if (active) setFindable(privacy.findableByUsername);
      } catch (error) {
        if (!active) return;
        if (error instanceof AuthRequestError && error.status === 401) {
          onSessionExpired();
          return;
        }
        setFailed(true);
        setMessage(error instanceof AuthRequestError ? error.message : 'Could not load this setting.');
      }
    }
    void load();
    return () => { active = false; };
  }, [attempt, onSessionExpired]);

  async function update(value: boolean) {
    if (saving || value === findable) return;
    setSaving(true);
    setMessage('');
    setFailed(false);
    try {
      const privacy = readDiscoveryPrivacy(await authRequest('discovery-privacy', 'PATCH', { findableByUsername: value }));
      if (!privacy) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      setFindable(privacy.findableByUsername);
      setMessage('Discovery privacy updated.');
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        onSessionExpired();
        return;
      }
      setFailed(true);
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not update this setting. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="account-edit-form" aria-labelledby="discovery-privacy-title">
      <h3 id="discovery-privacy-title">Discovery privacy</h3>
      {findable !== null && (
        <div className="form-field">
          <div className="presence-toggle-row">
            <input className="presence-toggle-checkbox" id="findableByUsername" type="checkbox"
              checked={findable} disabled={saving} aria-describedby="findableByUsernameHint"
              onChange={(event) => void update(event.currentTarget.checked)} />
            <label htmlFor="findableByUsername">Allow people to find me by username</label>
          </div>
          <span className="field-hint" id="findableByUsernameHint">
            Turning this off hides you from username search. Friends and visible recent participants can still interact with you.
          </span>
        </div>
      )}
      {findable === null && !failed && <p role="status">Loading discovery privacy…</p>}
      {message && <p className={failed ? 'form-message form-message-error' : 'form-message'} role={failed ? 'alert' : 'status'}>{message}</p>}
      {findable === null && failed && <button className="button-secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>}
      {saving && <p role="status">Saving discovery privacy…</p>}
    </section>
  );
}
