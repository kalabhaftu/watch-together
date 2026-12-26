'use client';

import { useState, type FormEvent } from 'react';
import {
  readAdminBrowserTerminationInput, type AdminBrowserSession,
} from '../../../../../../packages/contracts/admin-shared-browser';

function displayTime(value: string | null): string {
  return value ? new Date(value).toLocaleString() : 'Not started';
}

export function AdminBrowserSessionItem({ item, disabled, terminating, onTerminate }: {
  item: AdminBrowserSession;
  disabled: boolean;
  terminating: boolean;
  onTerminate(reason: string): Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const input = readAdminBrowserTerminationInput({ reason });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !input) return;
    if (await onTerminate(input.reason)) {
      setConfirming(false);
      setReason('');
    }
  }

  return (
    <li>
      <dl className="account-details">
        <div><dt>Session</dt><dd>{item.sessionId}</dd></div>
        <div><dt>Room</dt><dd>{item.roomId}</dd></div>
        <div><dt>Status</dt><dd>{item.status}</dd></div>
        <div><dt>Started</dt><dd>{displayTime(item.startedAt)}</dd></div>
        <div><dt>Expires</dt><dd>{displayTime(item.expiresAt)}</dd></div>
      </dl>
      {confirming ? (
        <form onSubmit={(event) => void submit(event)}>
          <label>
            Reason for termination
            <input
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
              minLength={8}
              maxLength={240}
              disabled={disabled}
              required
            />
          </label>
          <p className="fine-print">Provide 8–240 characters. The reason is recorded for administrative review.</p>
          <button className="button-secondary" type="submit" disabled={disabled || !input}>
            {terminating ? 'Terminating…' : 'Confirm termination'}
          </button>{' '}
          <button className="button-secondary" type="button" disabled={disabled} onClick={() => {
            setConfirming(false);
            setReason('');
          }}>Cancel</button>
        </form>
      ) : (
        <button className="button-secondary" type="button" disabled={disabled} onClick={() => setConfirming(true)}>
          Terminate session
        </button>
      )}
    </li>
  );
}
