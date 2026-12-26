'use client';

import { useEffect, useState } from 'react';
import type { Screening, ScreeningRsvp } from '../../../../../../../packages/contracts/scheduled-screenings';
import { ScreeningListItem } from './screening-list-item';
import styles from './room-screenings.module.css';

const PAGE_SIZE = 10;
const MAX_TIMER_MS = 2_147_483_647;

export function ScreeningList({ screenings, owner, busy, onRespond, onCancel }: {
  screenings: Screening[];
  owner: boolean;
  busy: boolean;
  onRespond: (id: string, response: ScreeningRsvp) => Promise<boolean>;
  onCancel: (id: string) => Promise<boolean>;
}) {
  const [now, setNow] = useState(Date.now);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const upcoming = screenings.filter((item) => item.status === 'scheduled' && Date.parse(item.startsAt) > now);
  const nextStart = upcoming.length ? Math.min(...upcoming.map((item) => Date.parse(item.startsAt))) : null;

  useEffect(() => {
    if (nextStart === null) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, Math.min(MAX_TIMER_MS, nextStart - Date.now() + 1)));
    return () => window.clearTimeout(timer);
  }, [nextStart, now]);

  return (
    <section className={styles.list} aria-labelledby="upcoming-screenings-title">
      <h3 id="upcoming-screenings-title">Upcoming screenings</h3>
      {upcoming.length === 0 ? <p className={styles.muted}>No upcoming screenings.</p> : (
        <ul className={styles.items}>
          {upcoming.slice(0, limit).map((screening) => (
            <ScreeningListItem key={screening.id} screening={screening} owner={owner} busy={busy}
              onRespond={onRespond} onCancel={onCancel} />
          ))}
        </ul>
      )}
      {upcoming.length > limit && (
        <button className="button-secondary" type="button" onClick={() => setLimit((current) => current + PAGE_SIZE)}>
          Show more
        </button>
      )}
    </section>
  );
}
