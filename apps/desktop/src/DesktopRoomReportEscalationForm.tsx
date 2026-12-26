import { useState, type FormEvent } from 'react';
import { readEscalationNote } from '../../../packages/contracts/room-report-escalations';
import { escalateDesktopRoomMessageReport } from './desktop-room-message-reports-client';

export function DesktopRoomReportEscalationForm({ roomId, reportId, onClose }: {
  roomId: string;
  reportId: string;
  onClose(): void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const validNote = readEscalationNote({ note });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validNote || busy || notice) return;
    setBusy(true);
    setError('');
    try {
      const result = await escalateDesktopRoomMessageReport(roomId, reportId, validNote);
      setNotice(result.status === 'open' ? 'Escalated for platform review.' : `This escalation is already ${result.status}.`);
      setNote('');
    } catch {
      setError('The escalation could not be confirmed. You can safely retry.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} aria-label="Escalate report" aria-busy={busy}>
      <p>Platform administrators receive your note, the report reason and identifiers. Message text and reporter identity are not included.</p>
      <p>Repeating an escalation keeps the original note and review status.</p>
      {!notice && <>
        <label>Escalation note
          <textarea value={note} maxLength={500} disabled={busy} onChange={(event) => setNote(event.currentTarget.value)} />
        </label>
        <p className="field-hint">Required. Up to 500 UTF-8 bytes.</p>
        <button className="secondary-button" type="submit" disabled={busy || !validNote}>Send escalation</button>
      </>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="text-button" type="button" disabled={busy} onClick={onClose}>{notice ? 'Close' : 'Cancel'}</button>
    </form>
  );
}
