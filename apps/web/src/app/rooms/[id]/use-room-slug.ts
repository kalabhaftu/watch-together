'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomRequestError } from '../../room-request';
import { getRoomSlug, updateRoomSlug } from './room-slug-client';

export function useRoomSlug(roomId: string) {
  const [slug, setSlug] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const inFlight = useRef(false);

  const reload = useCallback(async () => {
    if (inFlight.current) return;
    const current = ++generation.current;
    inFlight.current = true;
    setBusy(true);
    setReady(false);
    setMessage('');
    setFailed(false);
    try {
      const result = await getRoomSlug(roomId);
      if (current !== generation.current) return;
      setSlug(result.slug);
      setDraft(result.slug ?? '');
      setReady(true);
    } catch {
      if (current !== generation.current) return;
      setFailed(true);
      setMessage('The room link could not be loaded. Try again.');
    } finally {
      if (current === generation.current) { inFlight.current = false; setBusy(false); }
    }
  }, [roomId]);

  useEffect(() => {
    void reload();
    return () => { generation.current += 1; inFlight.current = false; };
  }, [reload]);

  async function save(value: string | null) {
    if (!ready || inFlight.current) return;
    const current = ++generation.current;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const result = await updateRoomSlug(roomId, value);
      if (current !== generation.current) return;
      setSlug(result.slug);
      setDraft(result.slug ?? '');
      setMessage(result.slug ? 'Room link saved.' : 'Room link cleared.');
    } catch (error) {
      if (current !== generation.current) return;
      setFailed(true);
      const status = error instanceof RoomRequestError ? error.status : 503;
      if (status === 409) setMessage('This room link is unavailable. Choose another.');
      else if (status === 400) setMessage('Enter a valid room link.');
      else {
        setReady(false);
        setMessage('The update could not be confirmed. Reload the room link before trying again.');
      }
    } finally {
      if (current === generation.current) { inFlight.current = false; setBusy(false); }
    }
  }

  return { slug, draft, setDraft, ready, busy, message, failed, reload, save };
}
