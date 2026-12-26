'use client';

import { useState, type FormEvent } from 'react';
import { readEscalationNote } from '../../../../../../../packages/contracts/room-report-escalations';
import { RoomRequestError } from '../../../room-request';
import { escalateRoomMessageReport } from '../../room-report-escalation-client';

export function RoomReportEscalationForm({ roomId, reportId, disabled, onBusyChange }: {
  roomId: string;
  reportId: string;
  disabled: boolean;
  onBusyChange(busy: boolean): void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const valid = readEscalationNote({ note }) !== null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || busy || !valid) return;
    setBusy(true);
    onBusyChange(true);
    setError('');
    try {
      const result = await escalateRoomMessageReport(roomId, reportId, note);
      setMessage(result.status === 'open' ? 'Escalated for platform review.' : `This escalation is already ${result.status}.`);
      setNote('');
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof RoomRequestError && cause.status >= 400 && cause.status < 500
        ? cause.message : 'The escalation could not be confirmed. You can safely retry.');
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  if (message) return <p role="status">{message}</p>;
  if (!open) return <button className="button-secondary" type="button" disabled={disabled} onClick={() => setOpen(true)}>Escalate to platform</button>;
  return (
    <form onSubmit={(event) => void submit(event)}>
      <p>Platform admins receive the report and room IDs, reason, and your note. Message text and private report details are not included.</p>
      <p>Repeating an escalation keeps the original note and review status. You can safely retry if the response was interrupted.</p>
      <label>
        Note for platform admins
        <textarea value={note} maxLength={500} required disabled={disabled || busy}
          onChange={(event) => setNote(event.currentTarget.value)} />
      </label>
      {note && !valid && <p role="status">Use plain text up to 500 UTF-8 bytes.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="button-primary" type="submit" disabled={disabled || busy || !valid}>Send escalation</button>
      <button className="button-secondary" type="button" disabled={busy} onClick={() => { setOpen(false); setError(''); }}>Cancel</button>
    </form>
  );
}
