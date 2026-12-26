import { useState } from 'react';
import type { RoomMessageReportDecision, RoomMessageReportReview } from '../../../packages/contracts/room-message-report-review';
import { ROOM_MESSAGE_REPORT_LABELS } from './desktop-room-message-report-labels';

export function DesktopRoomMessageReportReviewItem({ report, busy, onDecide }: {
  report: RoomMessageReportReview;
  busy: boolean;
  onDecide(id: string, status: RoomMessageReportDecision): Promise<boolean>;
}) {
  const [decision, setDecision] = useState<RoomMessageReportDecision | null>(null);
  return (
    <li>
      <strong>{ROOM_MESSAGE_REPORT_LABELS[report.reason]}</strong>
      <p>Message ID <code>{report.messageId}</code></p>
      <p>{report.messagePreview === null ? 'Message unavailable.' :
        report.messagePreview || 'No message text. The message may contain attachments.'}</p>
      <time dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString()}</time>
      {report.details && <p>{report.details}</p>}
      {decision ? (
        <div role="group" aria-label="Confirm report decision">
          <p>{decision === 'resolved' ? 'Resolve' : 'Dismiss'} this report?</p>
          <button className="text-button" type="button" disabled={busy}
            onClick={() => void onDecide(report.id, decision).then((done) => { if (done) setDecision(null); })}>Confirm</button>
          <button className="text-button" type="button" disabled={busy} onClick={() => setDecision(null)}>Cancel</button>
        </div>
      ) : (
        <div>
          <button className="text-button" type="button" disabled={busy} onClick={() => setDecision('resolved')}>Resolve</button>
          <button className="text-button" type="button" disabled={busy} onClick={() => setDecision('dismissed')}>Dismiss</button>
        </div>
      )}
    </li>
  );
}
