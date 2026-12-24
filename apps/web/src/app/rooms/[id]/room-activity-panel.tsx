'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomRequestError } from '../../room-request';
import type { RoomActivityEvent } from '../../room-activity-contract';
import { loadRoomActivityPage } from './room-activity-client';
import { roomActivityLabel } from './room-activity-labels';
import { useAutoDismiss } from './use-auto-dismiss';

function activityError(error: unknown): string {
  if (error instanceof RoomRequestError && error.status === 401) return 'Your sign-in expired. Sign in again to view room activity.';
  if (error instanceof RoomRequestError && (error.status === 403 || error.status === 404)) return 'Room activity is unavailable for this account.';
  return error instanceof RoomRequestError ? error.message : 'Room activity could not be loaded. Try again.';
}

function formatActivityDate(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function RoomActivityPanel({ roomId }: { roomId: string }) {
  const [events, setEvents] = useState<RoomActivityEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''), 8_000);
  const busyRef = useRef(false);
  const activeRef = useRef(true);

  const refresh = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError('');
    try {
      const page = await loadRoomActivityPage(roomId);
      if (!activeRef.current) return;
      setEvents(page.events);
      setNextCursor(page.nextCursor);
    } catch (requestError) {
      if (activeRef.current) setError(activityError(requestError));
    } finally {
      busyRef.current = false;
      if (activeRef.current) setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    activeRef.current = true;
    void refresh();
    return () => { activeRef.current = false; };
  }, [refresh]);

  async function loadOlder() {
    if (!nextCursor || busyRef.current) return;
    busyRef.current = true;
    setLoadingOlder(true);
    setError('');
    try {
      const page = await loadRoomActivityPage(roomId, nextCursor);
      if (!activeRef.current) return;
      setEvents((current) => {
        const known = new Set(current.map((event) => event.id));
        return [...current, ...page.events.filter((event) => !known.has(event.id))];
      });
      setNextCursor(page.nextCursor);
    } catch (requestError) {
      if (activeRef.current) setError(activityError(requestError));
    } finally {
      busyRef.current = false;
      if (activeRef.current) setLoadingOlder(false);
    }
  }

  return (
    <section className="room-activity-panel" aria-labelledby="room-activity-title" aria-busy={loading || loadingOlder}>
      <div className="room-activity-heading">
        <div>
          <h3 id="room-activity-title">Room activity</h3>
          <p>Recent room changes and member activity.</p>
        </div>
        <button className="button-secondary" type="button" onClick={() => void refresh()} disabled={loading || loadingOlder}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error ? <p className="room-activity-error" role="status">{error}</p> : null}
      {!error && loading && events.length === 0 ? <p className="room-activity-state" role="status">Loading room activity…</p> : null}
      {!error && !loading && events.length === 0 ? <p className="room-activity-empty">No room activity yet.</p> : null}

      {events.length > 0 ? (
        <ol className="room-activity-list" aria-label="Room activity events">
          {events.map((event) => (
            <li key={event.id}>
              <p>{roomActivityLabel(event)}</p>
              <time dateTime={event.createdAt}>{formatActivityDate(event.createdAt)}</time>
            </li>
          ))}
        </ol>
      ) : null}

      {nextCursor ? (
        <button className="button-secondary room-activity-older" type="button" onClick={() => void loadOlder()} disabled={loading || loadingOlder}>
          {loadingOlder ? 'Loading older activity…' : 'Load older activity'}
        </button>
      ) : null}
    </section>
  );
}
