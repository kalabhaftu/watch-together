import { useRef, useState, type FormEvent } from 'react';
import { accountEmailChangeError, requestDesktopAccountEmailChange } from './desktop-account-email-change-client';

export function DesktopAccountEmailChange({ currentEmail, verified }: { currentEmail: string; verified: boolean }) {
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !verified) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim().toLowerCase();
    const password = String(data.get('currentPassword') ?? '');
    const passwordField = form.elements.namedItem('currentPassword');
    if (passwordField instanceof HTMLInputElement) passwordField.value = '';
    setFeedback('');
    setFailed(false);
    if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ||
      !password || new TextEncoder().encode(password).byteLength > 1_024) {
      setFailed(true);
      setFeedback('Enter a valid email address and your current password.');
      return;
    }
    if (email === currentEmail.trim().toLowerCase()) {
      setFailed(true);
      setFeedback('Enter a different email address.');
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      await requestDesktopAccountEmailChange(email, password);
      form.reset();
      setFeedback('If the request can be completed, a confirmation link will be sent to the new address.');
    } catch (error) {
      setFailed(true);
      setFeedback(accountEmailChangeError(error));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="desktop-account-email-change-title" aria-busy={saving}>
      <h3 id="desktop-account-email-change-title">Change email</h3>
      {verified ? (
        <>
          <p className="field-hint">Open the confirmation link sent to your new address in the web app. Completing the change signs out all sessions.</p>
          <form className="profile-edit-form" onSubmit={(event) => void submit(event)} noValidate>
            <label className="field-label" htmlFor="desktop-account-new-email">New email address</label>
            <input id="desktop-account-new-email" name="email" type="email" autoComplete="email" maxLength={320} required disabled={saving} />
            <label className="field-label" htmlFor="desktop-account-email-password">Current password</label>
            <input id="desktop-account-email-password" name="currentPassword" type="password" autoComplete="current-password" maxLength={1024} required disabled={saving} />
            {feedback && <p className={failed ? 'room-settings-feedback room-settings-feedback-error' : 'room-settings-feedback'}
              role={failed ? 'alert' : 'status'}>{feedback}</p>}
            <button className="secondary-button" type="submit" disabled={saving}>{saving ? 'Requesting…' : 'Send confirmation link'}</button>
          </form>
        </>
      ) : <p className="field-hint">A verified account is required to change email.</p>}
    </section>
  );
}
