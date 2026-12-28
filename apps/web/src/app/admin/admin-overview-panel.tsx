'use client';

import Link from 'next/link';
import { useAdminOverview } from './use-admin-overview';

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
  return (
    <section aria-label="Service metrics">
      <dl className="account-details">
        <div><dt>Rooms</dt><dd>{overview.roomCount.toLocaleString()}</dd></div>
        <div><dt>Active rooms in the last 90 seconds</dt><dd>{overview.activeRoomCount.toLocaleString()}</dd></div>
        <div><dt>Running browser sessions</dt><dd>{overview.runningBrowserSessions.toLocaleString()}</dd></div>
        <div><dt>Tracked media-library storage</dt><dd>{formatBytes(overview.storedMediaBytes)} ({overview.storedMediaBytes.toLocaleString()} bytes)</dd></div>
      </dl>
      <button className="button-secondary" type="button" onClick={state.refresh}>Refresh overview</button>
      <Link className="button-secondary" href="/admin/report-escalations">Review report escalations</Link>
      <Link className="button-secondary" href="/admin/shared-browser-sessions">Manage browser sessions</Link>
      <Link className="button-secondary" href="/admin/service-health">View service health</Link>
      <Link className="button-secondary" href="/admin/storage-limit">Manage storage limit</Link>
      <Link className="button-secondary" href="/admin/users">Manage user sessions</Link>
      <Link className="button-secondary" href="/admin/rooms">Manage rooms</Link>
      <Link className="button-secondary" href="/admin/feature-flags">Manage feature flags</Link>
      <Link className="button-secondary" href="/admin/audit">Review audit history</Link>
    </section>
  );
}
