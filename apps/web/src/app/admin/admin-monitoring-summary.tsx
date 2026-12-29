'use client';

import Link from 'next/link';
import { useAdminServiceHealth } from './service-health/use-admin-service-health';
import styles from './admin-overview.module.css';

export function AdminMonitoringSummary() {
  const { state, refresh } = useAdminServiceHealth();
  return <section className={styles.monitor} aria-label="Service monitoring">
    <header><div><h2>Service monitoring</h2><p>Latest reported service status</p></div>
      <button type="button" className="button-secondary" disabled={state.kind === 'loading'} onClick={() => void refresh()}>Refresh health</button>
    </header>
    {state.kind === 'loading' && <p role="status">Checking services…</p>}
    {state.kind === 'unavailable' && <p role="alert">Health data is unavailable. Try refreshing.</p>}
    {(state.kind === 'denied' || state.kind === 'signed-out') && <p>Health data is restricted.</p>}
    {state.kind === 'ready' && <>
      <div className={styles.healthRows}>
        <div><span>Database</span><strong>Ready</strong></div>
        <div><span>Shared browser</span><strong>{state.health.sharedBrowser?.replaceAll('-', ' ') ?? 'Not reported'}</strong></div>
        <div><span>Media queue</span><strong>{state.health.mediaQueue.replaceAll("-", " ")}</strong></div>
        <div><span>Failed processing jobs</span><strong>{state.health.processing.failed.toLocaleString()}</strong></div>
      </div>
      <p>Checked {new Date(state.health.checkedAt).toLocaleString()}</p>
    </>}
    <Link href="/admin/service-health">Open service health</Link>
  </section>;
}
