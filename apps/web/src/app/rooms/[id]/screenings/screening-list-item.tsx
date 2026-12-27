'use client';
import { ThemeSelect } from '../../../ui/theme-select';


import { useState } from 'react';
import type { Screening, ScreeningRsvp } from '../../../../../../../packages/contracts/scheduled-screenings';
import { downloadScreeningCalendar } from '../../screening-calendar';
import styles from './room-screenings.module.css';

export function ScreeningListItem({ screening, owner, busy, onRespond, onCancel }: {
  screening: Screening;
  owner: boolean;
  busy: boolean;
  onRespond: (id: string, response: ScreeningRsvp) => Promise<boolean>;
  onCancel: (id: string) => Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState(false);
  const labelId = `screening-rsvp-${screening.id}`;

  async function cancel() {
    if (await onCancel(screening.id)) setConfirming(false);
  }

  return (
    <li className={styles.item}>
      <div className={styles.itemDetails}>
        <h4 id={`screening-title-${screening.id}`}>{screening.title}</h4>
        <time dateTime={screening.startsAt}>
          {new Date(screening.startsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
        <p className={styles.muted}>
          {screening.counts.going} going, {screening.counts.maybe} maybe
        </p>
      </div>
      <div className={styles.itemActions}>
        <div className={styles.rsvp}>
          <label id={`${labelId}-label`} htmlFor={labelId}>Your RSVP</label>
          <ThemeSelect id={labelId} aria-labelledby={`${labelId}-label screening-title-${screening.id}`}
            value={screening.rsvp ?? ''} disabled={busy}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === 'going' || value === 'maybe' || value === 'declined') {
                void onRespond(screening.id, value);
              }
            }}>
            <option value="" disabled>Choose a response</option>
            <option value="going">Going</option>
            <option value="maybe">Maybe</option>
            <option value="declined">Not going</option>
          </ThemeSelect>
        </div>
        <button className="button-secondary" type="button" disabled={busy}
          aria-label={`Add ${screening.title} to calendar`} onClick={() => downloadScreeningCalendar(screening)}>
          Add to calendar
        </button>
        {owner && (confirming ? (
          <div className={styles.confirm}>
            <p>Cancel this screening?</p>
            <button className="button-secondary" type="button" disabled={busy} onClick={() => void cancel()}>
              Confirm cancellation
            </button>
            <button className="button-secondary" type="button" disabled={busy} onClick={() => setConfirming(false)}>
              Keep screening
            </button>
          </div>
        ) : (
          <button className="button-secondary" type="button" disabled={busy}
            aria-label={`Cancel ${screening.title}`} onClick={() => setConfirming(true)}>
            Cancel screening
          </button>
        ))}
      </div>
    </li>
  );
}
