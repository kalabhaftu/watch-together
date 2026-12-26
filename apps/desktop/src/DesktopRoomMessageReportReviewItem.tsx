import { useState } from 'react';
import type { RoomMessageReportDecision, RoomMessageReportReview } from '../../../packages/contracts/room-message-report-review';
import { ROOM_MESSAGE_REPORT_LABELS } from './desktop-room-message-report-labels';
import { DesktopRoomReportEscalationForm } from './DesktopRoomReportEscalationForm';

export function DesktopRoomMessageReportReviewItem({ roomId, report, busy, onDecide }: {
  roomId: string;
  report: RoomMessageReportReview;
  busy: boolean;
  onDecide(id: string, status: RoomMessageReportDecision): Promise<boolean>;
}) {
  const [decision, setDecision] = useState<RoomMessageReportDecision | null>(null);
  const [escalating, setEscalating] = useState(false);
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
      ) : escalating ? (
        <DesktopRoomReportEscalationForm roomId={roomId} reportId={report.id} onClose={() => setEscalating(false)} />
      ) : (
        <div>
          <button className="text-button" type="button" disabled={busy} onClick={() => setDecision('resolved')}>Resolve</button>
          <button className="text-button" type="button" disabled={busy} onClick={() => setDecision('dismissed')}>Dismiss</button>
          <button className="text-button" type="button" disabled={busy} onClick={() => setEscalating(true)}>Escalate</button>
        </div>
      )}
    </li>
  );
}
