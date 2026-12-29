'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useViewer } from '../../viewer';
import { useAdminHttpMetrics } from './use-admin-http-metrics';
import type { HttpMetricsScope } from './admin-http-metrics-client';
import { HttpRequestVolume } from './http-request-volume';
import styles from './admin-http-metrics.module.css';

function latency(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} ms`;
}

export function AdminHttpMetricsPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p><Link href="/login?next=%2Fadmin%2Fhttp-metrics">Sign in to continue</Link></p>;
  return <MetricsForViewer key={viewer.id} />;
}

function MetricsForViewer() {
  const [scope, setScope] = useState<HttpMetricsScope>('instance');
  return <div className={styles.panel} role="region" aria-label="HTTP metrics">
    <div className={styles.actions}>
      <Link className="button-secondary" href="/admin">Administration overview</Link>
      <div className={styles.scopes} role="group" aria-label="Metrics scope">
        <button className="button-secondary" type="button" aria-pressed={scope === 'instance'}
          onClick={() => setScope('instance')}>Instance</button>
        <button className="button-secondary" type="button" aria-pressed={scope === 'cluster'}
          onClick={() => setScope('cluster')}>Cluster</button>
      </div>
    </div>
    <MetricsForScope key={scope} scope={scope} />
  </div>;
}

function MetricsForScope({ scope }: { scope: HttpMetricsScope }) {
  const { state, refresh } = useAdminHttpMetrics(scope);
  return <>
    <button className="button-secondary" type="button" disabled={state.kind === 'loading'} onClick={refresh}>Refresh metrics</button>
    {state.kind === 'loading' && <p role="status">Loading HTTP metrics…</p>}
    {state.kind === 'signed-out' && <p><Link href="/login?next=%2Fadmin%2Fhttp-metrics">Sign in to continue</Link></p>}
    {state.kind === 'denied' && <p role="status">HTTP metrics are restricted.</p>}
    {state.kind === 'unavailable' && <p role="alert">{scope === 'cluster'
      ? 'Cluster metrics are unavailable. Redis must be configured and reachable.' : 'HTTP metrics are temporarily unavailable.'}</p>}
    {state.kind === 'ready' && <>
      <p>Checked {new Date(state.metrics.checkedAt).toLocaleString()}</p>
      <dl className="account-details">
        <div><dt>Requests in five minutes</dt><dd>{state.metrics.requests.toLocaleString()}</dd></div>
        <div><dt>Client errors</dt><dd>{state.metrics.clientErrors.toLocaleString()}</dd></div>
        <div><dt>Server errors</dt><dd>{state.metrics.serverErrors.toLocaleString()}</dd></div>
        <div><dt>Mean latency</dt><dd>{latency(state.metrics.meanMs)}</dd></div>
        <div><dt>p95 upper bound</dt><dd>{latency(state.metrics.p95UpperBoundMs)}</dd></div>
      </dl>
      <p className="fine-print">{scope === 'cluster'
        ? 'Cluster totals are best effort and exclude the current ten-second bucket.'
        : 'Instance counters reset when the API process restarts.'} A missing p95 can mean no requests or latency above the largest bucket.</p>
      <HttpRequestVolume series={state.metrics.series} />
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption>One-minute intervals</caption>
          <thead><tr><th scope="col">From</th><th scope="col">Requests</th><th scope="col">4xx</th>
            <th scope="col">5xx</th><th scope="col">Mean</th><th scope="col">p95 bound</th></tr></thead>
          <tbody>{state.metrics.series.map((row) => <tr key={row.startAt}>
            <th scope="row">{new Date(row.startAt).toLocaleTimeString()}</th>
            <td>{row.requests.toLocaleString()}</td><td>{row.clientErrors.toLocaleString()}</td>
            <td>{row.serverErrors.toLocaleString()}</td><td>{latency(row.meanMs)}</td><td>{latency(row.p95UpperBoundMs)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {state.metrics.scope === 'instance' && <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption>Most used route templates</caption>
          <thead><tr><th scope="col">Route</th><th scope="col">Requests</th><th scope="col">Server errors</th><th scope="col">Mean</th></tr></thead>
          <tbody>{state.metrics.routes.map((row) => <tr key={row.route}>
            <th scope="row">{row.route}</th><td>{row.requests.toLocaleString()}</td>
            <td>{row.serverErrors.toLocaleString()}</td><td>{latency(row.meanMs)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </>}
  </>;
}
