'use client';

import Link from 'next/link';
import { RoomMessageReportReviewItem } from './room-message-report-review-item';
import { useRoomMessageReportReviews } from './use-room-message-report-reviews';

export function RoomMessageReportReviews({ roomId }: { roomId: string }) {
  const state = useRoomMessageReportReviews(roomId);
  return (
    <section aria-label="Open message reports">
      <Link className="button-secondary" href={`/rooms/${encodeURIComponent(roomId)}`}>Back to room</Link>
      <button className="button-secondary" type="button" disabled={state.busy} onClick={() => void state.refresh()}>Refresh</button>
      <p>Previews show the current visible message. Reviewing a report changes its status. Message deletion remains a separate action.</p>
      {state.error && <p className="form-message form-message-error" role="alert">{state.error}</p>}
      {state.notice && <p className="auth-status" role="status">{state.notice}</p>}
      {state.busy && !state.loaded && <p role="status">Loading reports…</p>}
      {state.loaded && !state.reports.length && <p role="status">No open reports on this page.</p>}
      {!!state.reports.length && <ul aria-label="Open reports">{state.reports.map((report) =>
        <RoomMessageReportReviewItem key={report.id} roomId={roomId} report={report} busy={state.busy} onDecide={state.decide} />)}</ul>}
      {state.cursor && <button className="button-secondary" type="button" disabled={state.busy}
        onClick={() => void state.loadMore()}>Load more</button>}
    </section>
  );
}
