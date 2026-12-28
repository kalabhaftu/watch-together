'use client';

import { useCallback, useEffect, useState } from 'react';
import { readRecentParticipantsResponse, type RecentParticipant } from '../../../../../packages/contracts/recent-participants';
import type { FriendBook } from '../../../../../packages/contracts/friends';
import { ProfileAvatar } from '../profile-photos/profile-avatar';
import styles from './friends-panel.module.css';

export function RecentParticipantsSection({ book, busy, onRequest, onSignedOut }: {
  book: FriendBook;
  busy: boolean;
  onRequest(username: string): Promise<boolean>;
  onSignedOut(): void;
}) {
  const [participants, setParticipants] = useState<RecentParticipant[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setParticipants([]);
    setState('loading');
    void (async () => {
      try {
        const response = await fetch('/api/recent-participants', {
          cache: 'no-store', signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) { onSignedOut(); return; }
        const data = response.ok ? readRecentParticipantsResponse(await response.json()) : null;
        if (controller.signal.aborted) return;
        if (!data) { setState('error'); return; }
        setParticipants(data.participants);
        setState('ready');
      } catch {
        if (!controller.signal.aborted) setState('error');
      }
    })();
    return () => controller.abort();
  }, [refresh, onSignedOut]);

  const friends = new Set(book.friends.map((person) => person.id));
  const incoming = new Set(book.incomingRequests.map((request) => request.user.id));
  const outgoing = new Set(book.outgoingRequests.map((request) => request.user.id));
  return <section className={styles.section} aria-labelledby="recent-participants-title">
    <div className={styles.sectionHeading}>
      <h2 id="recent-participants-title">Recent participants</h2>
      <button className="text-action" type="button" onClick={reload}>Refresh</button>
    </div>
    <p className={styles.empty}>People with visible presence who recently shared a room with you.</p>
    {state === 'loading' && <p role="status">Loading recent participants…</p>}
    {state === 'error' && <p role="alert">Recent participants are unavailable. Try refreshing.</p>}
    {state === 'ready' && (participants.length ? <ul className={styles.friendList}>
      {participants.map((person) => <li className={styles.friendRow} key={person.id}>
        <ProfileAvatar userId={person.id} initials={Array.from(person.displayName.trim())[0]?.toUpperCase() ?? 'W'} className={styles.avatar} />
        <span className={styles.friendCopy}>
          <strong>{person.displayName}</strong>
          <span>@{person.username}</span>
          <span>Last seen <time dateTime={person.lastSeenAt}>{new Date(person.lastSeenAt).toLocaleDateString()}</time></span>
        </span>
        {friends.has(person.id) ? <span>Friend</span> :
          incoming.has(person.id) ? <span>Request received</span> :
          outgoing.has(person.id) ? <span>Request sent</span> :
          <button className={styles.rowAction} type="button" disabled={busy}
            onClick={() => void onRequest(person.username)}>Add friend</button>}
      </li>)}
    </ul> : <p className={styles.empty}>No recent participants yet.</p>)}
  </section>;
}
