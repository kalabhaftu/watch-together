import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreateRoomQueueSuggestionRequest, RoomQueueSuggestion } from '../../../packages/contracts/room-queue-suggestions';
import {
  approveDesktopRoomQueueSuggestion,
  createDesktopRoomQueueSuggestion,
  listDesktopRoomQueueSuggestions,
  removeDesktopRoomQueueSuggestion,
} from './desktop-room-queue-suggestions-client';

function errorMessage(error: unknown): string {
  return typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
    ? error.message : 'Queue suggestions could not be updated. Try again.';
}

export function useDesktopRoomQueueSuggestions(roomId: string, onApproved: () => void) {
  const [suggestions, setSuggestions] = useState<RoomQueueSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const revision = useRef(0);
  const pending = useRef(false);

  const refresh = useCallback(async (preserveError = false) => {
    if (pending.current || document.visibilityState === 'hidden') return;
    const request = ++revision.current;
    try {
      const result = await listDesktopRoomQueueSuggestions(roomId);
      if (request !== revision.current) return;
      setSuggestions(result);
      if (!preserveError) setError('');
    } catch (cause) {
      if (request !== revision.current) return;
      setSuggestions([]);
      setError(errorMessage(cause));
    } finally {
      if (request === revision.current) setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    setSuggestions([]);
    setLoading(true);
    setBusy(false);
    setError('');
    setNotice('');
    pending.current = false;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      revision.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refresh]);

  const mutate = useCallback(async (operation: () => Promise<void>, message: string): Promise<boolean> => {
    if (pending.current) return false;
    pending.current = true;
    const request = ++revision.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await operation();
      if (request !== revision.current) return false;
      setNotice(message);
      return true;
    } catch (cause) {
      if (request === revision.current) setError(errorMessage(cause));
      return false;
    } finally {
      if (request === revision.current) {
        pending.current = false;
        setBusy(false);
        void refresh(true);
      }
    }
  }, [refresh]);

  return {
    suggestions, loading, busy, error, notice, refresh,
    create: (input: CreateRoomQueueSuggestionRequest) =>
      mutate(async () => { await createDesktopRoomQueueSuggestion(roomId, input); }, 'Suggestion added.'),
    remove: (id: string) =>
      mutate(() => removeDesktopRoomQueueSuggestion(roomId, id), 'Suggestion removed.'),
    approve: (suggestion: RoomQueueSuggestion) =>
      mutate(async () => {
        await approveDesktopRoomQueueSuggestion(roomId, suggestion);
        onApproved();
      }, 'Added to the room queue.'),
  };
}
