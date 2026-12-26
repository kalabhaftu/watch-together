'use client';

import { useEffect, useRef, useState } from 'react';
import { readAdminRoomSearch, type AdminRoom } from '../../../../../../packages/contracts/admin-rooms';
import { AdminRoomsError, searchAdminRooms, setAdminRoomSuspension } from './admin-rooms-client';

type Status = 'idle' | 'loading' | 'ready' | 'signed-out' | 'denied' | 'unavailable';

export function useAdminRooms() {
  const [status, setStatus] = useState<Status>('idle');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<AdminRoom[]>([]);
  const [updating, setUpdating] = useState<string | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  async function search(prefix: string) {
    const search = readAdminRoomSearch(prefix);
    if (active.current || !search) return;
    const controller = new AbortController();
    active.current = controller;
    setQuery(search);
    setStatus('loading');
    setItems([]);
    setMessage('');
    try {
      const list = await searchAdminRooms(search, controller.signal);
      if (controller.signal.aborted) return;
      setItems(list.items);
      setNeedsRefresh(false);
      setStatus('ready');
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = cause instanceof AdminRoomsError ? cause.status : 503;
      setStatus(code === 401 ? 'signed-out' : code === 403 ? 'denied' : 'unavailable');
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  async function change(roomId: string, suspended: boolean, reason: string) {
    if (active.current || needsRefresh || status !== 'ready' || !items.some((item) => item.roomId === roomId)) return;
    const controller = new AbortController();
    active.current = controller;
    setUpdating(roomId);
    setMessage('');
    try {
      await setAdminRoomSuspension(roomId, suspended, reason, controller.signal);
      if (controller.signal.aborted) return;
      setNeedsRefresh(true);
      setMessage('Room suspension updated. Refresh to see current status.');
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = cause instanceof AdminRoomsError ? cause.status : 503;
      if (code === 401 || code === 403) {
        setItems([]);
        setStatus(code === 401 ? 'signed-out' : 'denied');
      } else {
        setNeedsRefresh(true);
        setMessage('The change could not be confirmed. Refresh before retrying.');
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!controller.signal.aborted) setUpdating(null);
      }
    }
  }
  return { status, query, items, updating, needsRefresh, message, search, change };
}
