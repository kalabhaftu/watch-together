import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_ROOM_MEDIA_PICKS, type RoomMediaPickItem, type RoomMediaPicks } from '../../../packages/contracts/room-media-picks';
import { isExternalQueueSourceUrl } from '../../../packages/contracts/external-queue-source';
import { addDesktopPlaybackQueueItem } from './desktop-playback-queue-client';
import { createDesktopRoomQueueSuggestion } from './desktop-room-queue-suggestions-client';
import { loadDesktopRoomMediaPicks, loadDesktopRoomPickOptions, saveDesktopRoomMediaPicks } from './desktop-room-media-picks-client';

export function useDesktopRoomMediaPicks(roomId: string) {
  const [picks, setPicks] = useState<RoomMediaPicks | null>(null);
  const [options, setOptions] = useState<RoomMediaPickItem[] | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsReload, setNeedsReload] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const generation = useRef(0);
  const pending = useRef(false);

  const reload = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    const token = ++generation.current;
    setLoading(true); setError(''); setNotice('');
    try {
      const result = await loadDesktopRoomMediaPicks(roomId);
      if (token !== generation.current) return;
      setPicks(result); setSelection(result.items.map((item) => item.id)); setOptions(null); setNeedsReload(false);
      if (result.canManage) {
        try {
          const list = await loadDesktopRoomPickOptions(roomId);
          if (token === generation.current) setOptions(list);
        } catch {
          if (token === generation.current) setError('The room watchlist could not be loaded. Reload to edit picks.');
        }
      }
    } catch {
      if (token === generation.current) { setPicks(null); setOptions(null); setError('Room picks could not be loaded. Check your room access and retry.'); }
    } finally {
      if (token === generation.current) { pending.current = false; setLoading(false); }
    }
  }, [roomId]);

  useEffect(() => {
    pending.current = false;
    setPicks(null); setOptions(null); setSelection([]); setBusy(false);
    void reload();
    return () => { generation.current += 1; pending.current = false; };
  }, [reload]);

  const dirty = !!picks && (selection.length !== picks.items.length || selection.some((id, index) => id !== picks.items[index]?.id));

  function add(id: string) {
    if (!picks?.canManage || !options?.some((item) => item.id === id) || busy || needsReload) return;
    setSelection((previous) => previous.length < MAX_ROOM_MEDIA_PICKS && !previous.includes(id) ? [...previous, id] : previous);
  }
  function remove(id: string) {
    if (picks?.canManage && !busy && !needsReload) setSelection((previous) => previous.filter((item) => item !== id));
  }
  function move(id: string, direction: -1 | 1) {
    if (!picks?.canManage || busy || needsReload) return;
    setSelection((previous) => {
      const index = previous.indexOf(id); const target = index + direction;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }

  async function save() {
    if (!picks?.canManage || !dirty || pending.current || needsReload) return;
    pending.current = true; const token = ++generation.current;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await saveDesktopRoomMediaPicks(roomId, { itemIds: selection, expectedRevision: picks.revision });
      if (token === generation.current) { setPicks(result); setSelection(result.items.map((item) => item.id)); setNotice('Room picks saved.'); }
    } catch {
      if (token === generation.current) { setNeedsReload(true); setError('The update could not be confirmed. Reload picks before editing again.'); }
    } finally {
      if (token === generation.current) { pending.current = false; setBusy(false); }
    }
  }

  async function usePick(item: RoomMediaPickItem) {
    if (!picks || pending.current || !isExternalQueueSourceUrl(item.sourceUrl, import.meta.env.DEV)) return;
    pending.current = true; const token = ++generation.current;
    setBusy(true); setError(''); setNotice('');
    try {
      if (picks.canManage) await addDesktopPlaybackQueueItem(roomId, item.sourceUrl, item.title);
      else await createDesktopRoomQueueSuggestion(roomId, { sourceUrl: item.sourceUrl, title: item.title });
      if (token === generation.current) setNotice(picks.canManage ? 'Added to the playback queue.' : 'Suggested to the room queue.');
    } catch {
      if (token === generation.current) setError('The queue action could not be completed. Refresh the queue before retrying.');
    } finally {
      if (token === generation.current) { pending.current = false; setBusy(false); }
    }
  }
  return { picks, options, selection, busy, loading, needsReload, error, notice, dirty, reload, add, remove, move, save, usePick };
}

export type DesktopRoomMediaPicksState = ReturnType<typeof useDesktopRoomMediaPicks>;
