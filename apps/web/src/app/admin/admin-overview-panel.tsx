'use client';

import Link from 'next/link';
import { useAdminOverview } from './use-admin-overview';
import { AdminMonitoringSummary } from './admin-monitoring-summary';
import styles from './admin-overview.module.css';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes.toLocaleString()} bytes`;
  const units = ['KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${units[unit]}`;
}

export function AdminOverviewPanel() {
  const state = useAdminOverview();
  if (state.viewerLoading) return <p role="status">Checking your session…</p>;
  if (state.signedOut || state.result?.kind === 'signed-out') {
    return <p><Link href="/login?next=%2Fadmin">Sign in to continue</Link></p>;
  }
  if (!state.result) return <p role="status">Loading overview…</p>;
  if (state.result.kind === 'denied') return <p role="status">This overview is restricted.</p>;
  if (state.result.kind === 'unavailable') {
    return (
      <div>
        <p role="alert">The administration overview is temporarily unavailable.</p>
        <button className="button-secondary" type="button" onClick={state.refresh}>Try again</button>
      </div>
    );
  }
  const { overview } = state.result;
  const metrics = [
    ['Total rooms', overview.roomCount.toLocaleString(), '/admin/rooms'],
    ['Active rooms', overview.activeRoomCount.toLocaleString(), '/admin/rooms'],
    ['Browser sessions', overview.runningBrowserSessions.toLocaleString(), '/admin/shared-browser-sessions'],
    ['Media storage', formatBytes(overview.storedMediaBytes), '/admin/storage-limit'],
  ];
  return <section className={styles.overview} aria-label="Administration overview">
    <header className={styles.sectionHeader}>
      <div><h2>Platform activity</h2><p>Current reported totals</p></div>
      <button className="button-secondary" type="button" onClick={state.refresh}>Refresh overview</button>
    </header>
    <div className={styles.metrics}>{metrics.map(([label, value, href]) =>
      <Link key={label} href={href} className={styles.metric}>
        <span>{label}</span><strong>{value}</strong><small>View details</small>
      </Link>)}</div>
    <div className={styles.columns}>
      <AdminMonitoringSummary />
      <section className={styles.work} aria-label="Administration workflows">
        <header><h2>Operations</h2><p>Open a workspace to review or manage items.</p></header>
        {[
          ['Reports', 'Review escalated room reports', '/admin/report-escalations'],
          ['Users', 'Find users and manage sessions', '/admin/users'],
          ['Rooms', 'Search and manage rooms', '/admin/rooms'],
          ['HTTP metrics', 'Review request volume and latency', '/admin/http-metrics'],
          ['Feature flags', 'Manage platform feature availability', '/admin/feature-flags'],
          ['Audit history', 'Review administrative changes', '/admin/audit'],
        ].map(([label, description, href]) => <Link key={href} href={href}>
          <strong>{label}</strong><span>{description}</span>
        </Link>)}
      </section>
    </div>
  </section>;
}
