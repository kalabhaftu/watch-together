import { useCallback, useEffect, useRef, useState } from 'react';

/** Room-scoped permission reads stay fresh while the desktop window is visible. */
export function useDesktopRoomPermissionResource<T>(
  roomId: string,
  domain: 'playback' | 'chat',
  load: (roomId: string) => Promise<T>,
  save: (roomId: string, enabled: boolean) => Promise<T>,
) {
  const [state, setState] = useState<{ roomId: string; value: T | null }>({ roomId, value: null });
  const roomRef = useRef(roomId);
  const sequence = useRef(0);
  roomRef.current = roomId;

  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const value = await load(roomId);
      if (roomRef.current === roomId && sequence.current === request) setState({ roomId, value });
    } catch {
      if (roomRef.current === roomId && sequence.current === request) setState({ roomId, value: null });
    }
  }, [load, roomId]);

  useEffect(() => {
    void refresh();
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const onChange = (event: Event) => {
      if ((event as CustomEvent<string>).detail === roomId) void refresh();
    };
    const eventName = `watch:desktop-room-${domain}-permissions`;
    const timer = window.setInterval(refreshVisible, 10_000);
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener('focus', refreshVisible);
    window.addEventListener(eventName, onChange);
    return () => {
      ++sequence.current;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('focus', refreshVisible);
      window.removeEventListener(eventName, onChange);
    };
  }, [domain, refresh, roomId]);

  const update = useCallback(async (enabled: boolean) => {
    try {
      const value = await save(roomId, enabled);
      if (roomRef.current === roomId) {
        ++sequence.current;
        setState({ roomId, value });
        window.dispatchEvent(new CustomEvent(`watch:desktop-room-${domain}-permissions`, { detail: roomId }));
      }
    } catch (error) {
      if (roomRef.current === roomId) void refresh();
      throw error;
    }
  }, [domain, refresh, roomId, save]);

  return { permissions: state.roomId === roomId ? state.value : null, refresh, update };
}
