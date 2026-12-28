import { useRef, useState, type FormEvent } from 'react';
import type { DesktopUser } from './desktop-contracts';
import { clearDesktopAccountLocalDataOnThisDevice } from './desktop-account-deletion-local-data';
import { clearDesktopGuest, refreshDesktopGuestAccount, resendDesktopGuestVerification, upgradeDesktopGuest } from './desktop-guest-access-client';

type Props = {
  user: DesktopUser;
  onUserChange(user: DesktopUser): void;
  onCleared(localDataCleared: boolean): void;
};

export function DesktopGuestAccountPanel({ user, onUserChange, onCleared }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [verificationUrl, setVerificationUrl] = useState<string | null>(null);
  const active = useRef(false);

  async function upgrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    active.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await upgradeDesktopGuest(String(data.get('email') ?? '').trim(), String(data.get('password') ?? ''));
      form.reset();
      setMessage(result.message);
      setVerificationUrl(result.verificationUrl);
      onUserChange(result.user);
    } catch {
      setError('Could not upgrade this account. Check your connection and account status before retrying.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  async function clear() {
    if (active.current || !window.confirm('Permanently clear this guest account? Your private data and rooms you own will be deleted. Shared messages in other rooms remain. This cannot be undone.')) return;
    active.current = true;
    setBusy(true);
    setError('');
    try {
      await clearDesktopGuest(user.id);
      const cleaned = await clearDesktopAccountLocalDataOnThisDevice(user.id).catch(() => false);
      onCleared(cleaned);
    } catch {
      setError('Could not clear this guest account. Refresh your account status before retrying.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  async function verifyAction(action: 'refresh' | 'resend') {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    try {
      if (action === 'refresh') {
        const updated = await refreshDesktopGuestAccount();
        onUserChange(updated);
        setMessage(updated.emailVerifiedAt ? 'Email verified.' : 'Your email is still awaiting verification.');
      } else {
        const result = await resendDesktopGuestVerification(user.email);
        setMessage(result.message);
        setVerificationUrl(result.verificationUrl);
      }
    } catch {
      setError('Could not update verification status. Check your connection and try again.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  if (!user.isGuest) {
    return message || !user.emailVerifiedAt ? <section aria-label="Email verification" aria-busy={busy}>
      {!user.emailVerifiedAt && <><h2>Verify your email</h2><p>Open the verification link in your email in a browser, then refresh your account status here.</p>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void verifyAction('resend')}>Resend verification</button>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void verifyAction('refresh')}>Refresh verification status</button></>}
      {message && <p role="status">{message}</p>}
      {verificationUrl && <button className="text-button" type="button" onClick={() => {
        void navigator.clipboard.writeText(verificationUrl).then(() => setMessage('Development verification link copied.'))
          .catch(() => setError('Could not copy the verification link.'));
      }}>Copy development verification link</button>}
      {error && <p role="alert">{error}</p>}
    </section> : null;
  }
  return <section aria-labelledby="desktop-guest-account-title" aria-busy={busy}>
    <h2 id="desktop-guest-account-title">Guest account</h2>
    <p>Guest accounts expire 30 days after creation and cannot be recovered. This app also loses its session when closed. Upgrade and verify your email before closing it to keep access to your rooms, history and watchlist.</p>
    <form className="auth-form" onSubmit={(event) => void upgrade(event)}>
      <label className="field-label" htmlFor="desktop-guest-email">Email</label>
      <input id="desktop-guest-email" name="email" type="email" autoComplete="email" maxLength={320} required disabled={busy} />
      <label className="field-label" htmlFor="desktop-guest-password">New password</label>
      <input id="desktop-guest-password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={1024} required disabled={busy} />
      <button className="primary-button" type="submit" disabled={busy}>Upgrade guest account</button>
    </form>
    <p>Clearing your account deletes rooms you still own. Transfer ownership first to preserve them.</p>
    <button className="secondary-button" type="button" disabled={busy} onClick={() => void clear()}>Clear guest account</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
