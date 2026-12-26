'use client';

import { useState, type FormEvent } from 'react';
import {
  readAdminStorageLimitUpdate, type AdminStorageLimit, type AdminStorageLimitUpdate,
} from '../../../../../../packages/contracts/admin-storage-limit';

type Props = {
  limit: AdminStorageLimit;
  disabled: boolean;
  onSave: (update: AdminStorageLimitUpdate) => Promise<void>;
};

export function AdminStorageLimitForm({ limit, disabled, onSave }: Props) {
  const [mode, setMode] = useState<'set' | 'reset'>('set');
  const [value, setValue] = useState(String(limit.configuredLimitBytes ?? limit.effectiveLimitBytes ?? ''));
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [review, setReview] = useState<AdminStorageLimitUpdate | null>(null);

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const bytes = mode === 'reset' ? null : /^\d+$/u.test(value.trim()) ? Number(value.trim()) : NaN;
    const update = readAdminStorageLimitUpdate({ limitBytes: bytes, expectedRevision: limit.revision, reason });
    if (!update) {
      setError('Enter a whole number of bytes (zero or greater) and a reason of 8–240 characters.');
      return;
    }
    if (update.limitBytes !== null && limit.maximumLimitBytes !== null && update.limitBytes > limit.maximumLimitBytes) {
      setError('The limit cannot exceed the maximum deployment limit.');
      return;
    }
    if (update.limitBytes === limit.configuredLimitBytes) {
      setError('This setting is already configured.');
      return;
    }
    setError('');
    setReview(update);
  }

  if (review) {
    return (
      <section aria-label="Confirm storage limit update">
        <h2>Confirm storage limit update</h2>
        <p>{review.limitBytes === null ? 'Restore the deployment default.' : `Set the limit to ${review.limitBytes.toLocaleString()} bytes.`}</p>
        {review.limitBytes === 0 ? <p>New storage growth will be frozen.</p> : null}
        <p>Audit reason: {review.reason}</p>
        <button className="button-secondary" type="button" disabled={disabled} onClick={() => void onSave(review)}>Confirm update</button>{' '}
        <button className="button-secondary" type="button" disabled={disabled} onClick={() => setReview(null)}>Go back</button>
      </section>
    );
  }

  return (
    <form onSubmit={prepare}>
      <fieldset disabled={disabled}>
        <legend>Change storage limit</legend>
        <label>
          <input type="radio" name="storage-limit-mode" checked={mode === 'set'} onChange={() => setMode('set')} />
          Set a limit
        </label>
        <label>
          <input type="radio" name="storage-limit-mode" checked={mode === 'reset'} onChange={() => setMode('reset')} />
          Use deployment default
        </label>
        {mode === 'set' ? (
          <label>
            Limit in bytes
            <input type="text" inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value)} required />
            <span className="fine-print">Set to 0 to freeze new storage growth.</span>
          </label>
        ) : null}
        <label>
          Audit reason
          <input type="text" value={reason} maxLength={240} minLength={8} required onChange={(event) => setReason(event.target.value)} />
        </label>
        {error ? <p role="alert">{error}</p> : null}
        <button className="button-secondary" type="submit">Review update</button>
      </fieldset>
    </form>
  );
}
