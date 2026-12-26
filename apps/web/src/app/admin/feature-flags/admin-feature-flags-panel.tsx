'use client';

import Link from 'next/link';
import { useViewer } from '../../viewer';
import { AdminFeatureFlagItem } from './admin-feature-flag-item';
import { useAdminFeatureFlags } from './use-admin-feature-flags';

export function AdminFeatureFlagsPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Ffeature-flags">Sign in</Link></p>;
  return <FlagsForViewer key={viewer.id} />;
}

function FlagsForViewer() {
  const state = useAdminFeatureFlags();
  return (
    <section aria-label="Feature flag administration">
      <Link className="button-secondary" href="/admin">Administration overview</Link>{' '}
      <button className="button-secondary" type="button" disabled={state.status === 'loading' || state.updating !== null}
        onClick={() => void state.refresh()}>Refresh flags</button>
      {state.status === 'loading' ? <p role="status">Loading feature flags…</p> : null}
      {state.status === 'signed-out' ? <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Ffeature-flags">Sign in</Link></p> : null}
      {state.status === 'denied' ? <p role="status">Feature flag management is restricted.</p> : null}
      {state.status === 'unavailable' ? <p role="alert">Feature flags could not be loaded. Refresh to try again.</p> : null}
      {state.message ? <p role={state.needsRefresh ? 'alert' : 'status'}>{state.message}</p> : null}
      {state.status === 'ready' ? (
        <ul aria-label="Platform feature flags">
          {state.items.map((flag) => <AdminFeatureFlagItem key={`${flag.key}:${flag.revision}`} flag={flag}
            disabled={state.updating !== null || state.needsRefresh} updating={state.updating === flag.key}
            onChange={(reason) => state.change(flag, reason)} />)}
        </ul>
      ) : null}
    </section>
  );
}
