import { useEffect, useState, type FormEvent } from 'react';
import { updateMediaDeletionSchedule } from './media-deletion-schedule-client';
import styles from './media-library.module.css';
import scheduleStyles from './media-asset-deletion-schedule.module.css';

function localDateTime(iso: string): string {
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function MediaAssetDeletionSchedule({ assetId, deleteAt, onChanged }: {
  assetId: string;
  deleteAt: string | null;
  onChanged(): Promise<void> | void;
}) {
  const [date, setDate] = useState(() => deleteAt ? localDateTime(deleteAt) : '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    setDate(deleteAt ? localDateTime(deleteAt) : '');
  }, [deleteAt]);

  async function save(value: string | null) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await updateMediaDeletionSchedule(assetId, value);
      if (value === null) setDate('');
      setMessage(value ? 'Deletion scheduled.' : 'Scheduled deletion removed.');
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The deletion schedule could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const time = new Date(date).getTime();
    const now = Date.now();
    if (!Number.isFinite(time) || time < now + 60_000 || time > now + 365 * 86_400_000) {
      setError('Choose a date between 1 minute and 365 days from now.');
      return;
    }
    void save(new Date(time).toISOString());
  }

  return (
    <details className={`${styles.fileDetails} ${scheduleStyles.schedule}`}>
      <summary>Scheduled deletion</summary>
      <p>{deleteAt ? `Scheduled for ${new Date(deleteAt).toLocaleString()}.` : 'No deletion scheduled.'}</p>
      <p>Scheduling permanently deletes this video and its processed files at the selected local time.</p>
      <form className={scheduleStyles.form} onSubmit={submit}>
        <label>
          Delete at
          <input type="datetime-local" required value={date} disabled={busy}
            onChange={(event) => setDate(event.currentTarget.value)} />
        </label>
        <button className={styles.secondaryButton} type="submit" disabled={busy || !date}>Schedule deletion</button>
        {deleteAt ? (
          <button className={styles.textButton} type="button" disabled={busy} onClick={() => void save(null)}>
            Remove schedule
          </button>
        ) : null}
      </form>
      {message ? <p role="status">{message}</p> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </details>
  );
}
