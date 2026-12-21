'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';
import { clearAccountOutboxesOnThisDevice } from './account-deletion-local-data';

export function AnonymousAccountPanel({ accountId }: { accountId: string }) {
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');
  const [mustTransfer, setMustTransfer] = useState(false);

  async function clear() {
    if (
      clearing ||
      !window.confirm(
        'Permanently clear this anonymous account? You’ll lose your profile, library, watchlist and history. Empty rooms you own may be deleted. Shared messages remain. This can’t be undone.',
      )
    )
      return;
    setClearing(true);
    setError('');
    setMustTransfer(false);
    try {
      await authRequest('anonymous', 'DELETE', { accountId });
    } catch (cause) {
      setClearing(false);
      setMustTransfer(
        cause instanceof AuthRequestError && cause.status === 409 && cause.message.includes('Transfer ownership'),
      );
      setError(cause instanceof AuthRequestError ? cause.message : 'Could not clear the account. Try again.');
      return;
    }
    const cleaned = await clearAccountOutboxesOnThisDevice(accountId).catch(() => false);
    window.location.replace(cleaned ? '/login' : '/account/deleted?localCleanup=incomplete');
  }

  return (
    <section className="auth-result" aria-labelledby="anonymous-account-title">
      <h2 id="anonymous-account-title">Anonymous account</h2>
      <p>
        You’ll lose access 30 days after creating this account, or sooner if you clear this browser’s cookies. Anonymous
        accounts can’t be recovered.
      </p>
      <button className="button-secondary" type="button" disabled={clearing} onClick={() => void clear()}>
        {clearing ? 'Clearing account…' : 'Clear account and switch to sign-in'}
      </button>
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
      {mustTransfer && (
        <Link className="text-action" href="/rooms">
          Manage room ownership
        </Link>
      )}
    </section>
  );
}
