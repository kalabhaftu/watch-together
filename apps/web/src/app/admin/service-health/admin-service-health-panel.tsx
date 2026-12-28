'use client';

import Link from 'next/link';
import { useViewer } from '../../viewer';
import { useAdminServiceHealth } from './use-admin-service-health';
import { ProcessingFailures } from './processing-failures';

export function AdminServiceHealthPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p><Link href="/login?next=%2Fadmin%2Fservice-health">Sign in to continue</Link></p>;
  return <ServiceHealthForViewer key={viewer.id} />;
}

function ServiceHealthForViewer() {
  const { state, refresh } = useAdminServiceHealth();
  return (
    <section aria-label="Service health">
      <Link className="button-secondary" href="/admin">Administration overview</Link>{' '}
      <button className="button-secondary" type="button" disabled={state.kind === 'loading'} onClick={() => void refresh()}>
        Refresh health
      </button>
      {state.kind === 'loading' ? <p role="status">Checking service health…</p> : null}
      {state.kind === 'signed-out' ? (
        <p><Link href="/login?next=%2Fadmin%2Fservice-health">Sign in to continue</Link></p>
      ) : null}
      {state.kind === 'denied' ? <p role="status">Service health is restricted.</p> : null}
      {state.kind === 'unavailable' ? <p role="alert">Service health could not be loaded. Try refreshing.</p> : null}
      {state.kind === 'ready' ? (
        <>
          <p>Checked {new Date(state.health.checkedAt).toLocaleString()}</p>
          <dl className="account-details">
            <div><dt>Database</dt><dd>Ready</dd></div>
            {state.health.databasePool && (
              <>
                <div><dt>This API instance’s database connections</dt><dd>{state.health.databasePool.total} / {state.health.databasePool.maximum}</dd></div>
                <div><dt>Idle database connections</dt><dd>{state.health.databasePool.idle}</dd></div>
                <div><dt>Connection requests waiting</dt><dd>{state.health.databasePool.waiting}</dd></div>
              </>
            )}
            <div><dt>Shared-browser runtime preflight</dt><dd>{
              state.health.sharedBrowser === 'ready' ? 'Ready'
                : state.health.sharedBrowser === 'disabled' ? 'Disabled'
                  : state.health.sharedBrowser === 'unavailable' ? 'Unavailable' : 'Not reported'
            }</dd></div>
            <div><dt>Media queue connection</dt><dd>{
              state.health.mediaQueue === 'ready' ? 'Ready'
                : state.health.mediaQueue === 'not-configured' ? 'Not configured' : 'Unavailable'
            }</dd></div>
            <div><dt>Waiting processing jobs</dt><dd>{state.health.processing.waiting.toLocaleString()}</dd></div>
            <div><dt>Active processing jobs</dt><dd>{state.health.processing.active.toLocaleString()}</dd></div>
            <div><dt>Failed processing jobs</dt><dd>{state.health.processing.failed.toLocaleString()}</dd></div>
          </dl>
          <ProcessingFailures failures={state.health.processingFailures} />
          <p className="fine-print">Browser preflight checks Docker and trusted services. Live video, audio and filtering require separate verification. Queue connectivity does not establish that a media worker is running.</p>
        </>
      ) : null}
    </section>
  );
}
