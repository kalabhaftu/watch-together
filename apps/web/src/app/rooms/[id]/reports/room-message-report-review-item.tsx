import { useState } from 'react';
import type { RoomMessageReportDecision, RoomMessageReportReview } from '../../../../../../../packages/contracts/room-message-report-review';

export function RoomMessageReportReviewItem({ report, busy, onDecide }: {
  report: RoomMessageReportReview;
  busy: boolean;
  onDecide(id: string, status: RoomMessageReportDecision): Promise<boolean>;
}) {
  const [decision, setDecision] = useState<RoomMessageReportDecision | null>(null);
  return (
    <li className="room-members">
      <h3>{report.reason === 'inappropriate' ? 'Inappropriate content' : report.reason[0]!.toUpperCase() + report.reason.slice(1)}</h3>
      <p>Message ID <code>{report.messageId}</code></p>
      {report.messagePreview === null ? <p>Message unavailable.</p> : report.messagePreview ? (
        <blockquote style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{report.messagePreview}</blockquote>
      ) : <p>Message has no text. It may contain an attachment.</p>}
      <p><time dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString()}</time></p>
      {report.details && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{report.details}</p>}
      {decision ? (
        <div role="group" aria-label="Confirm report decision">
          <p>{decision === 'resolved' ? 'Resolve' : 'Dismiss'} this report?</p>
          <button className="button-primary" type="button" disabled={busy}
            onClick={() => void onDecide(report.id, decision).then((done) => { if (done) setDecision(null); })}>Confirm</button>
          <button className="button-secondary" type="button" disabled={busy} onClick={() => setDecision(null)}>Cancel</button>
        </div>
      ) : (
        <div>
          <button className="button-secondary" type="button" disabled={busy} onClick={() => setDecision('resolved')}>Resolve</button>
          <button className="button-secondary" type="button" disabled={busy} onClick={() => setDecision('dismissed')}>Dismiss</button>
        </div>
      )}
    </li>
  );
}
