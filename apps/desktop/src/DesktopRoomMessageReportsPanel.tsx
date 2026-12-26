import { useState } from 'react';
import { DesktopRoomMessageReportReviewItem } from './DesktopRoomMessageReportReviewItem';
import { useDesktopRoomMessageReports } from './useDesktopRoomMessageReports';

function ReportsReview({ roomId }: { roomId: string }) {
  const state = useDesktopRoomMessageReports(roomId);
  return (
    <div aria-busy={state.busy}>
      <p className="field-hint">Reviewing changes the report status. Message deletion remains a separate action.</p>
      <button className="text-button" type="button" disabled={state.busy} onClick={() => void state.refresh()}>Refresh reports</button>
      {state.error && <p role="alert">{state.error}</p>}
      {state.notice && <p role="status">{state.notice}</p>}
      {state.busy && !state.loaded && <p role="status">Loading reports…</p>}
      {state.loaded && !state.reports.length && <p role="status">No open reports on this page.</p>}
      {state.reports.length > 0 && <ul aria-label="Open message reports">
        {state.reports.map((report) => <DesktopRoomMessageReportReviewItem key={report.id} roomId={roomId} report={report}
          busy={state.busy} onDecide={state.decide} />)}
      </ul>}
      {state.cursor && <button className="secondary-button" type="button" disabled={state.busy}
        onClick={() => void state.loadMore()}>Load more</button>}
    </div>
  );
}

export function DesktopRoomMessageReportsPanel({ roomId, isOwner }: { roomId: string; isOwner: boolean }) {
  const [open, setOpen] = useState(false);
  if (!isOwner) return null;
  return (
    <section className="room-settings-card" aria-labelledby={`desktop-reports-title-${roomId}`}>
      <h2 id={`desktop-reports-title-${roomId}`}>Message reports</h2>
      <button className="secondary-button" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close reports' : 'Review reports'}
      </button>
      {open && <ReportsReview key={roomId} roomId={roomId} />}
    </section>
  );
}
