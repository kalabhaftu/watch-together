import { useRef, useState, type FormEvent } from 'react';
import {
  isRoomMessageReportReason, readRoomMessageReportRequest, ROOM_MESSAGE_REPORT_REASONS,
  type RoomMessageReportReason,
} from '../../../packages/contracts/room-message-reports';
import { submitDesktopRoomMessageReport } from './desktop-room-message-reports-client';
import { ROOM_MESSAGE_REPORT_LABELS } from './desktop-room-message-report-labels';

export function DesktopRoomMessageReportForm({ roomId, messageId, onClose }: {
  roomId: string; messageId: string; onClose(): void;
}) {
  const [reason, setReason] = useState<RoomMessageReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || submitted) return;
    const input = readRoomMessageReportRequest({ reason, details });
    if (!input) {
      setFailed(true);
      setFeedback('Choose a reason and keep details within 500 UTF-8 bytes.');
      return;
    }
    pending.current = true;
    setBusy(true);
    setFailed(false);
    setFeedback('');
    try {
      const result = await submitDesktopRoomMessageReport(roomId, messageId, input);
      setSubmitted(true);
      setFeedback(result.status === 'open' ? 'Your report is open for review.' : `Your earlier report was ${result.status}.`);
    } catch {
      setFailed(true);
      setFeedback('The report could not be confirmed. Check room access and try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-label="Report message" aria-busy={busy}>
      {submitted ? (
        <>
          <p role="status">{feedback}</p>
          <button className="text-button" type="button" onClick={onClose}>Done</button>
        </>
      ) : (
        <form className="room-settings-form" onSubmit={(event) => void submit(event)}>
          <label className="field-label" htmlFor={`desktop-report-reason-${messageId}`}>Report reason</label>
          <select id={`desktop-report-reason-${messageId}`} value={reason} required disabled={busy}
            onChange={(event) => { if (isRoomMessageReportReason(event.currentTarget.value)) setReason(event.currentTarget.value); }}>
            <option value="" disabled>Choose a reason</option>
            {ROOM_MESSAGE_REPORT_REASONS.map((value) => <option key={value} value={value}>{ROOM_MESSAGE_REPORT_LABELS[value]}</option>)}
          </select>
          <label className="field-label" htmlFor={`desktop-report-details-${messageId}`}>Additional details (optional)</label>
          <textarea id={`desktop-report-details-${messageId}`} value={details} rows={3} maxLength={500} disabled={busy}
            onChange={(event) => setDetails(event.currentTarget.value)} />
          <p className="field-hint">Up to 500 UTF-8 bytes.</p>
          {feedback && <p role={failed ? 'alert' : 'status'}>{feedback}</p>}
          <div>
            <button className="text-button" type="submit" disabled={busy || !reason}>{busy ? 'Submitting…' : 'Submit report'}</button>
            <button className="text-button" type="button" disabled={busy} onClick={onClose}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
