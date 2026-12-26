import { lazy, Suspense, useRef, useState } from 'react';
import type { DesktopUser, RoomSummary } from './desktop-contracts';
import { startDesktopGuest } from './desktop-guest-access-client';
import styles from './desktop-guest-entry.module.css';

const DesktopGuestInviteFlow = lazy(() => import('./DesktopGuestInviteFlow').then(({ DesktopGuestInviteFlow }) => ({ default: DesktopGuestInviteFlow })));

export type DesktopGuestAccountReady = (user: DesktopUser, room?: RoomSummary) => void;

export function DesktopGuestEntry({ onAccountReady }: { onAccountReady: DesktopGuestAccountReady }) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);

  async function start() {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    try {
      onAccountReady(await startDesktopGuest());
    } catch {
      setError('Could not start a guest account. Check the connection and try again.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  if (inviteOpen) return <Suspense fallback={<p role="status">Loading guest invitation…</p>}>
    <DesktopGuestInviteFlow onAccountReady={onAccountReady} onClose={() => setInviteOpen(false)} />
  </Suspense>;
  return <section aria-label="Guest access">
    <p className="field-hint">Guest sessions are temporary. Upgrade and verify your email before closing the app to recover your account later.</p>
    <div className={styles.actions}>
      <button className="secondary-button" type="button" disabled={busy} onClick={() => void start()}>{busy ? 'Starting guest account…' : 'Continue as guest'}</button>
      <button className="text-button" type="button" disabled={busy} onClick={() => setInviteOpen(true)}>Watch with a guest invite</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}
