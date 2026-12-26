'use client';

import { useState, type FormEvent } from 'react';
import { readAdminUserRevokeInput, type AdminUser } from '../../../../../../packages/contracts/admin-users';

export function AdminUserItem({ user, self, disabled, revoking, onRevoke }: {
  user: AdminUser;
  self: boolean;
  disabled: boolean;
  revoking: boolean;
  onRevoke(reason: string): Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const input = readAdminUserRevokeInput({ reason });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || self || !input) return;
    await onRevoke(input.reason);
    setConfirming(false);
    setReason('');
  }

  return (
    <li>
      <dl className="account-details">
        <div><dt>Account</dt><dd>{user.displayName} (@{user.username}){user.isGuest ? ' · Guest' : ''}</dd></div>
        <div><dt>User ID</dt><dd>{user.userId}</dd></div>
        <div><dt>Created</dt><dd>{new Date(user.createdAt).toLocaleString()}</dd></div>
        <div><dt>Active sign-in sessions</dt><dd>{user.activeSessions.toLocaleString()}</dd></div>
      </dl>
      {self ? <p className="fine-print">You cannot revoke your own sessions here.</p> : confirming ? (
        <form onSubmit={(event) => void submit(event)}>
          <p>Revoke all Watch sign-in sessions for @{user.username}? Existing external media connections may persist until their own expiry.</p>
          <label>
            Audit reason
            <input value={reason} onChange={(event) => setReason(event.target.value)}
              minLength={8} maxLength={240} disabled={disabled} required />
          </label>
          <button className="button-secondary" type="submit" disabled={disabled || !input}>
            {revoking ? 'Revoking…' : 'Confirm revocation'}
          </button>{' '}
          <button className="button-secondary" type="button" disabled={disabled} onClick={() => {
            setConfirming(false); setReason('');
          }}>Cancel</button>
        </form>
      ) : (
        <button className="button-secondary" type="button" disabled={disabled || user.activeSessions === 0}
          onClick={() => setConfirming(true)}>Revoke sessions</button>
      )}
    </li>
  );
}
