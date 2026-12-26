import { useRef, useState, type FormEvent } from 'react';
import type { DesktopUser } from './desktop-contracts';
import type { DesktopGuestAccountReady } from './DesktopGuestEntry';
import { getDesktopGuestRoom, joinDesktopGuestInvite, promoteDesktopGuestRoom, signInForDesktopGuestInvite, startDesktopGuest } from './desktop-guest-access-client';
import { readDesktopRoomInviteToken } from './desktop-room-invite-join';
import { isValidDesktopRoomPassword } from './desktop-room-password-contract';
import { DesktopGuestRoomView } from './DesktopGuestRoomView';

function statusOf(error: unknown): number | null {
  return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number' ? error.status : null;
}

export function DesktopGuestInviteFlow({ onAccountReady, onClose }: { onAccountReady: DesktopGuestAccountReady; onClose(): void }) {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [accountOptions, setAccountOptions] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const [account, setAccount] = useState<DesktopUser | null>(null);
  const active = useRef(false);

  async function run(action: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (cause) {
      setError(statusOf(cause) === 401 && roomId
        ? 'Guest access or your sign-in may have expired. Ask the host for a new invite or check your account.'
        : 'The request could not be completed. Check the invitation, password and connection before retrying.');
    } finally { active.current = false; setBusy(false); }
  }

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const invite = String(data.get('invite') ?? '');
    const password = String(data.get('password') ?? '');
    if (!readDesktopRoomInviteToken(invite) || (password && !isValidDesktopRoomPassword(password))) {
      setError('Enter a valid invitation link or token and an optional password of 8 to 128 characters.');
      return;
    }
    void run(async () => {
      const id = await joinDesktopGuestInvite(invite, password || undefined);
      await getDesktopGuestRoom(id);
      setRoomId(id);
    });
  }

  async function promote(user: DesktopUser) {
    if (!roomId) return;
    setAccount(user);
    const room = await promoteDesktopGuestRoom(roomId);
    onAccountReady(user, room);
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      const user = await signInForDesktopGuestInvite(String(data.get('email') ?? '').trim(), String(data.get('password') ?? ''));
      await promote(user);
    });
  }

  if (!roomId) return <section aria-label="Watch with a guest invite" aria-busy={busy}>
    <h2>Watch with a guest invite</h2>
    <form className="auth-form" onSubmit={join}>
      <label className="field-label" htmlFor="desktop-guest-invite">Invitation link or token</label>
      <input id="desktop-guest-invite" name="invite" autoComplete="off" required disabled={busy} />
      <label className="field-label" htmlFor="desktop-guest-room-password">Room password, if required</label>
      <input id="desktop-guest-room-password" name="password" type="password" autoComplete="off" maxLength={128} disabled={busy} />
      <button className="primary-button" type="submit" disabled={busy}>Join as invite guest</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <button className="text-button" type="button" disabled={busy} onClick={onClose}>Back</button>
  </section>;

  return <section aria-label="Guest room" aria-busy={busy}>
    <DesktopGuestRoomView key={roomId} roomId={roomId} />
    <p>Chat, calls and room controls require an account. Your invitation seat can be moved into a guest or existing account. Guest account sessions are lost when the app closes. Upgrade and verify your email to recover the account.</p>
    {account ? <div>
      <p role="status">Signed in. This room has not been moved into your account yet.</p>
      <button className="secondary-button" type="button" disabled={busy} onClick={() => void run(() => promote(account))}>Retry moving room</button>
      <button className="text-button" type="button" disabled={busy} onClick={() => onAccountReady(account)}>Continue to account</button>
    </div> : accountOptions ? <div>
      {signIn ? <form className="auth-form" onSubmit={login}>
        <label className="field-label" htmlFor="guest-login-email">Email</label>
        <input id="guest-login-email" name="email" type="email" autoComplete="email" required disabled={busy} />
        <label className="field-label" htmlFor="guest-login-password">Password</label>
        <input id="guest-login-password" name="password" type="password" autoComplete="current-password" required disabled={busy} />
        <button className="primary-button" type="submit" disabled={busy}>Sign in and move room</button>
      </form> : <>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void run(async () => promote(await startDesktopGuest()))}>Continue with guest account</button>
        <button className="text-button" type="button" disabled={busy} onClick={() => setSignIn(true)}>Sign in</button>
      </>}
      <button className="text-button" type="button" disabled={busy} onClick={() => { setAccountOptions(false); setSignIn(false); setError(''); }}>Keep watching</button>
    </div> : <button className="secondary-button" type="button" disabled={busy} onClick={() => setAccountOptions(true)}>Use room features</button>}
    {error && <p role="alert">{error}</p>}
    {!account && <button className="text-button" type="button" disabled={busy} onClick={onClose}>Leave guest view</button>}
  </section>;
}
