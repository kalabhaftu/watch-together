'use client';
import { ThemeSelect } from '../../ui/theme-select';


import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  isRoomMessageReportReason, readRoomMessageReportRequest, ROOM_MESSAGE_REPORT_REASONS,
  type RoomMessageReportReason,
} from '../../../../../../packages/contracts/room-message-reports';
import { reportRoomMessage } from '../room-message-reports-client';
import { RoomRequestError } from '../../room-request';

const REASON_LABELS: Record<RoomMessageReportReason, string> = {
  spam: 'Spam',
  harassment: 'Harassment',
  inappropriate: 'Inappropriate content',
  other: 'Other',
};

export function RoomMessageReportDialog({ roomId, messageId, onClose }: {
  roomId: string;
  messageId: string;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const [reason, setReason] = useState<RoomMessageReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || submitted) return;
    const input = readRoomMessageReportRequest({ reason, details });
    if (!input) {
      setFailed(true);
      setFeedback('Choose a reason and keep the details within 500 UTF-8 bytes.');
      return;
    }
    pending.current = true;
    setBusy(true);
    setFeedback('');
    setFailed(false);
    try {
      const result = await reportRoomMessage(roomId, messageId, input);
      setSubmitted(true);
      setFeedback(result.status === 'open' ? 'Your report is open for review.'
        : `Your earlier report was ${result.status}.`);
    } catch (error) {
      setFailed(true);
      setFeedback(error instanceof RoomRequestError && error.status > 0 && error.status < 500
        ? error.message : 'The report could not be confirmed. You can safely try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="room-queue-dialog" aria-labelledby={`report-title-${messageId}`}
      onCancel={(event) => { if (pending.current) event.preventDefault(); }} onClose={onClose}>
      <header>
        <h2 id={`report-title-${messageId}`}>Report message</h2>
        <button className="room-queue-close" type="button" disabled={busy}
          onClick={() => dialog.current?.close()} aria-label="Close report dialog">×</button>
      </header>
      {submitted ? (
        <div className="room-queue-feedback">
          <p role="status">{feedback}</p>
          <button className="button-primary" type="button" onClick={() => dialog.current?.close()}>Done</button>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} aria-busy={busy}>
          <p>Choose a reason for reporting this room message.</p>
          <label htmlFor={`report-reason-${messageId}`}>Reason</label>
          <ThemeSelect id={`report-reason-${messageId}`} value={reason} required disabled={busy}
            onChange={(event) => { if (isRoomMessageReportReason(event.currentTarget.value)) setReason(event.currentTarget.value); }}>
            <option value="" disabled>Choose a reason</option>
            {ROOM_MESSAGE_REPORT_REASONS.map((item) => <option key={item} value={item}>{REASON_LABELS[item]}</option>)}
          </ThemeSelect>
          <label htmlFor={`report-details-${messageId}`}>Additional details (optional)</label>
          <textarea id={`report-details-${messageId}`} value={details} rows={3} maxLength={500} disabled={busy}
            aria-describedby={`report-details-hint-${messageId}`} onChange={(event) => setDetails(event.currentTarget.value)} />
          <p className="field-hint" id={`report-details-hint-${messageId}`}>Up to 500 UTF-8 bytes.</p>
          {feedback && <p role={failed ? 'alert' : 'status'}>{feedback}</p>}
          <button className="button-primary" type="submit" disabled={busy || !reason}>
            {busy ? 'Submitting…' : 'Submit report'}
          </button>
        </form>
      )}
    </dialog>
  );
}
