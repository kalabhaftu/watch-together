import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { isRoomMessageClientId } from '../../../packages/contracts/room-messages';

type StreamEnvelope = { roomId?: unknown; streamId?: unknown };

function streamIdForRoom(value: unknown, roomId: string): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const envelope = value as StreamEnvelope;
  if (typeof envelope.roomId !== 'string' || envelope.roomId.toLowerCase() !== roomId ||
    !isRoomMessageClientId(envelope.streamId)) return null;
  return envelope.streamId.toLowerCase();
}

/** Observe the chat-owned room stream without starting a competing native stream. */
export function useDesktopRoomPlaybackEvents(roomId: string, onResync: () => void) {
  const [connected, setConnected] = useState(false);
  const resyncRef = useRef(onResync);
  resyncRef.current = onResync;

  useEffect(() => {
    setConnected(false);
    const target = roomId.toLowerCase();
    if (!isRoomMessageClientId(target)) return;
    let disposed = false;
    let streamId: string | null = null;
    const listeners: UnlistenFn[] = [];

    const addListener = async (name: string, handler: (id: string) => void) => {
      const unlisten = await listen<unknown>(name, (event) => {
        const id = streamIdForRoom(event.payload, target);
        if (!disposed && id) handler(id);
      });
      if (disposed) unlisten();
      else listeners.push(unlisten);
    };

    const changed = (id: string) => {
      // The stream may have connected before this view mounted. Its events only
      // trigger an authenticated read, so the first matching event can attach it.
      if (streamId === null) streamId = id;
      if (streamId === id) {
        setConnected(true);
        resyncRef.current();
      }
    };
    const disconnected = (id: string) => {
      if (streamId === id) {
        streamId = null;
        setConnected(false);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') setConnected(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    const subscribe = async () => {
      await addListener('desktop-room-chat-events-connected', (id) => {
        streamId = id;
        setConnected(true);
        resyncRef.current();
      });
      await addListener('desktop-room-chat-events-disconnected', disconnected);
      await addListener('desktop-room-chat-events-revoked', disconnected);
      await addListener('desktop-room-playback-changed', changed);
      await addListener('desktop-room-queue-changed', changed);
      if (!disposed) resyncRef.current();
    };
    void subscribe().catch(() => {
      listeners.splice(0).forEach((unlisten) => unlisten());
      // The controller keeps polling if native event listeners are unavailable.
    });
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      listeners.splice(0).forEach((unlisten) => unlisten());
    };
  }, [roomId]);
  return connected;
}
