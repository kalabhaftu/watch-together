'use client';

import Link from 'next/link';
import { useViewer } from '../../viewer';
import { AdminStorageLimitForm } from './admin-storage-limit-form';
import { useAdminStorageLimit } from './use-admin-storage-limit';

function bytes(value: number | null, empty: string) {
  return value === null ? empty : `${value.toLocaleString()} bytes`;
}

export function AdminStorageLimitPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Fstorage-limit">Sign in</Link></p>;
  return <StorageLimitForViewer key={viewer.id} />;
}

function StorageLimitForViewer() {
  const { state, refresh, save } = useAdminStorageLimit();
  return (
    <section aria-label="Storage limit management">
      <Link className="button-secondary" href="/admin">Administration overview</Link>{' '}
      <button className="button-secondary" type="button" disabled={state.kind === 'loading' || (state.kind === 'ready' && state.saving)} onClick={() => void refresh()}>
        Reload limit
      </button>
      {state.kind === 'loading' ? <p role="status">Loading storage limit…</p> : null}
      {state.kind === 'signed-out' ? <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Fstorage-limit">Sign in</Link></p> : null}
      {state.kind === 'denied' ? <p role="status">Storage limit management is restricted.</p> : null}
      {state.kind === 'unavailable' ? <p role="alert">The storage limit could not be loaded. Reload to try again.</p> : null}
      {state.kind === 'ready' ? (
        <>
          <dl className="account-details">
            <div><dt>Configured limit</dt><dd>{bytes(state.limit.configuredLimitBytes, 'Deployment default')}</dd></div>
            <div><dt>Effective limit</dt><dd>{bytes(state.limit.effectiveLimitBytes, 'No cap configured')}</dd></div>
            <div><dt>Maximum deployment limit</dt><dd>{bytes(state.limit.maximumLimitBytes, 'No cap configured')}</dd></div>
          </dl>
          {state.message ? <p role={state.needsRefresh ? 'alert' : 'status'}>{state.message}</p> : null}
          <AdminStorageLimitForm key={state.limit.revision} limit={state.limit}
            disabled={state.saving || state.needsRefresh} onSave={save} />
        </>
      ) : null}
    </section>
  );
}
