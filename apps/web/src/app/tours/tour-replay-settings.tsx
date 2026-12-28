'use client';

import { useRouter } from 'next/navigation';
import { lastTourRoom, requestTourReplay, type TourKind } from './tour-storage';
import styles from './product-tour.module.css';

export function TourReplaySettings({ accountId }: { accountId: string }) {
  const router = useRouter();
  function replay(kind: TourKind) {
    requestTourReplay(accountId, kind);
    const roomId = kind === 'room' ? lastTourRoom(accountId) : null;
    router.push(kind === 'home' ? '/home' : roomId ? `/rooms/${encodeURIComponent(roomId)}` : '/rooms');
  }
  return (
    <section className={styles.settings} aria-labelledby="account-tour-title">
      <h2 id="account-tour-title">Guides</h2>
      <div>
        <button className="button-secondary" type="button" onClick={() => replay('home')}>Replay home tour</button>
        <button className="button-secondary" type="button" onClick={() => replay('room')}>Replay room tour</button>
      </div>
      <p>The room tour opens your last room, or starts when you open a room.</p>
    </section>
  );
}
