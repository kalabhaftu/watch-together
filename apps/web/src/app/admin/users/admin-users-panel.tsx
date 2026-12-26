'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { readAdminUserSearch } from '../../../../../../packages/contracts/admin-users';
import { useViewer } from '../../viewer';
import { AdminUserItem } from './admin-user-item';
import { useAdminUsers } from './use-admin-users';

export function AdminUsersPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Fusers">Sign in</Link></p>;
  return <UsersForViewer key={viewer.id} viewerId={viewer.id} />;
}

function UsersForViewer({ viewerId }: { viewerId: string }) {
  const state = useAdminUsers();
  const [prefix, setPrefix] = useState('');
  const [invalid, setInvalid] = useState(false);
  const busy = state.status === 'loading' || state.revoking !== null;

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = prefix.trim().toLowerCase();
    if (!readAdminUserSearch(query)) { setInvalid(true); return; }
    setInvalid(false);
    void state.search(query);
  }

  return (
    <section aria-label="User session administration">
      <Link className="button-secondary" href="/admin">Administration overview</Link>
      <form onSubmit={search}>
        <label>
          Username prefix
          <input value={prefix} onChange={(event) => setPrefix(event.target.value)}
            maxLength={24} disabled={busy || state.needsRefresh} required />
        </label>
        <button className="button-secondary" type="submit" disabled={busy || state.needsRefresh}>Search users</button>
        {invalid ? <p role="alert">Use 3–24 lowercase letters, digits, or underscores.</p> : null}
      </form>
      {state.query ? (
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void state.search(state.query)}>
          Refresh results
        </button>
      ) : null}
      {state.status === 'loading' ? <p role="status">Searching users…</p> : null}
      {state.status === 'signed-out' ? <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Fusers">Sign in</Link></p> : null}
      {state.status === 'denied' ? <p role="status">User administration is restricted.</p> : null}
      {state.status === 'unavailable' ? <p role="alert">Users could not be loaded. Refresh to try again.</p> : null}
      {state.message ? <p role={state.needsRefresh && state.message.startsWith('Revocation') ? 'alert' : 'status'}>{state.message}</p> : null}
      {state.status === 'ready' ? (
        <>
          <p>Results for @{state.query}, up to 50 accounts.</p>
          {!state.items.length ? <p>No matching accounts.</p> : (
            <ul aria-label="Matching users">
              {state.items.map((user) => <AdminUserItem key={user.userId} user={user}
                self={user.userId === viewerId.toLowerCase()} disabled={busy || state.needsRefresh}
                revoking={state.revoking === user.userId} onRevoke={(reason) => state.revoke(user.userId, reason)} />)}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
}
