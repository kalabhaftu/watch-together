'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_ROOM_MEDIA_PICKS, type RoomMediaPicks, type RoomMediaPickItem,
} from '../../../../../../../packages/contracts/room-media-picks';
import { isExternalQueueSourceUrl } from '../../../../../../../packages/contracts/external-queue-source';
import { RoomRequestError } from '../../../room-request';
import { createRoomQueueSuggestion } from '../../room-queue-suggestions-client';
import { addWatchlistItemToQueue, loadRoomWatchlist } from '../watchlist-client';
import { getRoomMediaPicks, saveRoomMediaPicks } from './room-media-picks-client';

export function useRoomMediaPicks(roomId: string) {
  const [picks, setPicks] = useState<RoomMediaPicks | null>(null);
  const [options, setOptions] = useState<RoomMediaPickItem[] | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsReload, setNeedsReload] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const generation = useRef(0);
  const pending = useRef(false);

  const reload = useCallback(async () => {
    if (pending.current) return;
    const current = ++generation.current;
    pending.current = true;
    setLoading(true);
    setError('');
    setNotice('');
    setSignedOut(false);
    try {
      const result = await getRoomMediaPicks(roomId);
      if (current !== generation.current) return;
      setPicks(result);
      setSelection(result.items.map((item) => item.id));
      setOptions(null);
      setNeedsReload(false);
      if (result.canManage) {
        try {
          const items = await loadRoomWatchlist(roomId);
          if (current === generation.current) setOptions(items.map((item) => ({ ...item, id: item.id.toLowerCase() })));
        } catch {
          if (current === generation.current) setError('The room watchlist could not be loaded. Reload to edit picks.');
        }
      }
    } catch (cause) {
      if (current !== generation.current) return;
      setPicks(null);
      setOptions(null);
      setSignedOut(cause instanceof RoomRequestError && cause.status === 401);
      setError('Room picks are unavailable. Check your room access and try again.');
    } finally {
      if (current === generation.current) { pending.current = false; setLoading(false); }
    }
  }, [roomId]);

  useEffect(() => {
    void reload();
    return () => { generation.current += 1; pending.current = false; };
  }, [reload]);

  const dirty = !!picks && (selection.length !== picks.items.length ||
    selection.some((id, index) => id !== picks.items[index]?.id));

  function add(id: string) {
    if (!picks?.canManage || !options?.some((item) => item.id === id) || busy || needsReload) return;
    setSelection((previous) => previous.length < MAX_ROOM_MEDIA_PICKS && !previous.includes(id) ? [...previous, id] : previous);
  }
  function remove(id: string) {
    if (!picks?.canManage || busy || needsReload) return;
    setSelection((previous) => previous.filter((item) => item !== id));
  }
  function move(id: string, direction: -1 | 1) {
    if (!picks?.canManage || busy || needsReload) return;
    setSelection((previous) => {
      const index = previous.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function save() {
    if (!picks?.canManage || !dirty || pending.current || needsReload) return;
    const current = ++generation.current;
    pending.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await saveRoomMediaPicks(roomId, { itemIds: selection, expectedRevision: picks.revision });
      if (current !== generation.current) return;
      setPicks(result);
      setSelection(result.items.map((item) => item.id));
      setNotice('Room picks saved.');
    } catch (cause) {
      if (current !== generation.current) return;
      setNeedsReload(true);
      setError(cause instanceof RoomRequestError && cause.status === 409
        ? 'Room picks changed elsewhere. Reload before editing again.'
        : 'The update could not be confirmed. Reload before editing again.');
    } finally {
      if (current === generation.current) { pending.current = false; setBusy(false); }
    }
  }

  async function usePick(item: RoomMediaPickItem) {
    if (!picks || pending.current || !isExternalQueueSourceUrl(item.sourceUrl, process.env.NODE_ENV === 'development')) return;
    const current = ++generation.current;
    pending.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      if (picks.canManage) await addWatchlistItemToQueue(roomId, item);
      else await createRoomQueueSuggestion(roomId, { sourceUrl: item.sourceUrl, title: item.title });
      if (current === generation.current) setNotice(picks.canManage
        ? 'Added to the playback queue.' : 'Suggested to the room queue.');
    } catch (cause) {
      if (current === generation.current) setError(cause instanceof RoomRequestError
        ? cause.message : 'The queue action could not be completed.');
    } finally {
      if (current === generation.current) { pending.current = false; setBusy(false); }
    }
  }

  return { picks, options, selection, busy, loading, needsReload, signedOut, error, notice, dirty, reload, add, remove, move, save, usePick };
}
