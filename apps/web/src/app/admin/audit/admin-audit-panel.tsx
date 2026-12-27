'use client';

import Link from 'next/link';
import type { AdminAuditAction } from '../../../../../../packages/contracts/admin-audit';
import { useViewer } from '../../viewer';
import { useAdminAudit } from './use-admin-audit';

const labels: Record<AdminAuditAction, string> = {
  feature_flag_changed: 'Feature flag changed',
  room_suspended: 'Room suspended',
  room_resumed: 'Room resumed',
  sessions_revoked: 'User sessions revoked',
  storage_limit_changed: 'Storage limit changed',
  browser_termination: 'Browser termination',
};

export function AdminAuditPanel() {
  const viewer = useViewer();
  if (viewer === undefined) return <p role="status">Checking your session…</p>;
  if (viewer === null) return <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Faudit">Sign in</Link></p>;
  return <AuditForViewer key={viewer.id} />;
}

function AuditForViewer() {
  const audit = useAdminAudit();
  return <section aria-label="Administrative audit history">
    <Link className="button-secondary" href="/admin">Administration overview</Link>{' '}
    <button className="button-secondary" type="button" disabled={audit.busy} onClick={audit.refresh}>Refresh history</button>
    {audit.status === 'loading' && <p role="status">Loading audit history…</p>}
    {audit.status === 'signed-out' && <p>Sign in to view audit history.</p>}
    {audit.status === 'denied' && <p role="status">Audit history is restricted.</p>}
    {audit.status === 'unavailable' && <p role="alert">Audit history is unavailable. Refresh to try again.</p>}
    {audit.status === 'ready' && !audit.items.length && <p>No administrative events recorded.</p>}
    {audit.items.map(item => <article className="auth-result" key={item.action + ':' + item.id}>
      <h2>{labels[item.action]}</h2>
      <p><time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString()}</time></p>
      <p>{item.detail}</p>
      {item.actorId && <p>Actor ID: {item.actorId}</p>}
      {item.target && <p>Target: {item.target}</p>}
      <p>Reason: {item.reason}</p>
    </article>)}
    {audit.error && <p role="alert">{audit.error}</p>}
    {audit.cursor && <button className="button-secondary" type="button" disabled={audit.busy} onClick={audit.more}>
      {audit.busy ? 'Loading…' : 'Load older events'}
    </button>}
  </section>;
}
