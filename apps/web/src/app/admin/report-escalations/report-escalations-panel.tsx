'use client';

import Link from 'next/link';
import { ReportEscalationItem } from './report-escalation-item';
import { useReportEscalations } from './use-report-escalations';

export function ReportEscalationsPanel() {
  const state = useReportEscalations();
  if (state.restricted === 'signed-out') {
    return <p>Sign in to continue. <Link href="/login?next=%2Fadmin%2Freport-escalations">Sign in</Link></p>;
  }
  if (state.restricted === 'denied') return <p role="status">Platform report review is restricted.</p>;
  return (
    <section aria-label="Platform report escalations">
      <Link className="button-secondary" href="/admin">Administration overview</Link>
      <button className="button-secondary" type="button" disabled={state.busy} onClick={() => void state.refresh()}>Refresh</button>
      <p>Review only the information explicitly shared by room owners. Decisions update the platform escalation.</p>
      {state.error && <p className="form-message form-message-error" role="alert">{state.error}</p>}
      {state.notice && <p className="auth-status" role="status">{state.notice}</p>}
      {state.busy && !state.loaded && <p role="status">Loading escalations…</p>}
      {state.loaded && !state.items.length && <p role="status">No open escalations on this page.</p>}
      {!!state.items.length && (
        <ul aria-label="Open escalations">
          {state.items.map((item) => <ReportEscalationItem key={item.reportId} item={item}
            disabled={state.busy || state.needsRefresh} onDecide={state.decide} />)}
        </ul>
      )}
      {state.cursor && <button className="button-secondary" type="button" disabled={state.busy || state.needsRefresh}
        onClick={() => void state.loadMore()}>Load more</button>}
    </section>
  );
}
