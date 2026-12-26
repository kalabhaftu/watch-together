import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef } from 'react';
import {
  isRoomMessageClientId,
  readRoomMessageMutationEvent,
  readRoomMessagesChangedEvent,
} from '../../../packages/contracts/room-messages';

const INITIAL_RECONNECT_MS = 2_000;
const MAX_RECONNECT_MS = 30_000;
const RATE_LIMIT_RECONNECT_MS = 30_000;

type RoomStreamEnvelope = { roomId?: unknown; streamId?: unknown; status?: unknown };
type RoomTypingEnvelope = RoomStreamEnvelope & { event?: unknown };
type RoomMessagesChangedEnvelope = RoomStreamEnvelope & { latestMessageSequence?: unknown };
type RoomMessageMutationEnvelope = RoomStreamEnvelope & { changed?: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function belongsToStream(value: unknown, roomId: string, streamId: string | null): value is RoomStreamEnvelope {
  return streamId !== null && isRecord(value) &&
    typeof value.roomId === 'string' && value.roomId.toLowerCase() === roomId &&
    typeof value.streamId === 'string' && value.streamId.toLowerCase() === streamId;
}

function terminalStatus(value: unknown): boolean {
  return isRecord(value) && [401, 403, 404].includes(Number(value.status));
}

/** Owns the native room event stream lifecycle and validates stream fencing before forwarding events. */
export function useDesktopRoomChatEventsStream({
  roomId,
  enabled,
  onMessagesChanged,
  onMessageMutated,
  onEventsConnected,
  onTypingEvent,
  onStreamStopped,
  onStreamRevoked,
  keepBackgroundConnection = false,
}: {
  roomId: string;
  enabled: boolean;
  onMessagesChanged(): void;
  onMessageMutated(): void;
  onEventsConnected(): void;
  onTypingEvent(value: unknown): void;
  onStreamStopped(): void;
  onStreamRevoked(): void;
  keepBackgroundConnection?: boolean;
}): void {
  const commandQueueRef = useRef<Promise<void>>(Promise.resolve());
  const revokedRoomRef = useRef<string | null>(null);
  const onMessagesChangedRef = useRef(onMessagesChanged);
  const onMessageMutatedRef = useRef(onMessageMutated);
  const onEventsConnectedRef = useRef(onEventsConnected);
  const onTypingEventRef = useRef(onTypingEvent);
  const onStreamStoppedRef = useRef(onStreamStopped);
  const onStreamRevokedRef = useRef(onStreamRevoked);
  onMessagesChangedRef.current = onMessagesChanged;
  onMessageMutatedRef.current = onMessageMutated;
  onEventsConnectedRef.current = onEventsConnected;
  onTypingEventRef.current = onTypingEvent;
  onStreamStoppedRef.current = onStreamStopped;
  onStreamRevokedRef.current = onStreamRevoked;

  useEffect(() => {
    const targetRoomId = roomId.toLowerCase();
    if (revokedRoomRef.current !== null && revokedRoomRef.current !== targetRoomId) revokedRoomRef.current = null;
    if (!enabled || !isRoomMessageClientId(targetRoomId) || revokedRoomRef.current === targetRoomId) return;

    let disposed = false;
    let connecting = false;
    let reconnectWhenReady = false;
    let streamRequested = false;
    let activeStreamId: string | null = null;
    let accessRevoked = false;
    let reconnectTimer: number | null = null;
    let reconnectDelayMs = INITIAL_RECONNECT_MS;
    let unlisten: Array<() => void> = [];

    const callStreamCommand = (command: string, streamId: string): Promise<void> => {
      const request = commandQueueRef.current
        .catch(() => undefined)
        .then(() => invoke(command, { roomId: targetRoomId, streamId }))
        .then(() => undefined);
      commandQueueRef.current = request;
      return request;
    };

    const removeListeners = () => {
      unlisten.forEach((unsubscribe) => unsubscribe());
      unlisten = [];
    };

    const stopStream = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      const streamId = activeStreamId;
      activeStreamId = null;
      if (streamRequested && streamId) {
        void callStreamCommand('desktop_stop_room_chat_events_stream', streamId).catch(() => undefined);
      }
      streamRequested = false;
      removeListeners();
      if (!disposed) onStreamStoppedRef.current();
    };

    const scheduleReconnect = (minimumDelay = INITIAL_RECONNECT_MS) => {
      if (disposed || accessRevoked || (!keepBackgroundConnection && document.visibilityState !== 'visible') || reconnectTimer !== null) return;
      const delay = Math.max(reconnectDelayMs, minimumDelay);
      reconnectDelayMs = Math.min(delay * 2, MAX_RECONNECT_MS);
      const jitterLimit = Math.max(0, Math.min(delay * 0.2, MAX_RECONNECT_MS - delay));
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delay + Math.random() * jitterLimit);
    };

    const markRevoked = () => {
      if (disposed) return;
      accessRevoked = true;
      revokedRoomRef.current = targetRoomId;
      stopStream();
      onStreamRevokedRef.current();
    };

    const connect = async (): Promise<void> => {
      if (disposed || accessRevoked || (!keepBackgroundConnection && document.visibilityState !== 'visible')) return;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (connecting) {
        reconnectWhenReady = true;
        return;
      }
      if (streamRequested) return;

      connecting = true;
      try {
        const stopMessagesChanged = await listen<RoomMessagesChangedEnvelope>('desktop-room-chat-messages-changed', (event) => {
          const payload = event.payload;
          if (disposed || !belongsToStream(payload, targetRoomId, activeStreamId) || !isRecord(payload)) return;
          if (readRoomMessagesChangedEvent({ latestMessageSequence: payload.latestMessageSequence })) {
            onMessagesChangedRef.current();
          }
        });
        if (disposed) { stopMessagesChanged(); return; }
        unlisten.push(stopMessagesChanged);

        const stopMessageMutated = await listen<RoomMessageMutationEnvelope>('desktop-room-chat-message-changed', (event) => {
          const payload = event.payload;
          if (disposed || !belongsToStream(payload, targetRoomId, activeStreamId) || !isRecord(payload)) return;
          if (readRoomMessageMutationEvent({ changed: payload.changed })) onMessageMutatedRef.current();
        });
        if (disposed) { stopMessageMutated(); return; }
        unlisten.push(stopMessageMutated);

        const stopTyping = await listen<RoomTypingEnvelope>('desktop-room-chat-typing', (event) => {
          if (disposed || !belongsToStream(event.payload, targetRoomId, activeStreamId)) return;
          onTypingEventRef.current(isRecord(event.payload) ? event.payload.event : undefined);
        });
        if (disposed) { stopTyping(); return; }
        unlisten.push(stopTyping);

        const stopConnected = await listen<RoomStreamEnvelope>('desktop-room-chat-events-connected', (event) => {
          if (!disposed && belongsToStream(event.payload, targetRoomId, activeStreamId)) {
            reconnectDelayMs = INITIAL_RECONNECT_MS;
            onEventsConnectedRef.current();
          }
        });
        if (disposed) { stopConnected(); return; }
        unlisten.push(stopConnected);

        const stopDisconnected = await listen<RoomStreamEnvelope>('desktop-room-chat-events-disconnected', (event) => {
          if (!disposed && belongsToStream(event.payload, targetRoomId, activeStreamId)) {
            const status = isRecord(event.payload) ? Number(event.payload.status) : 0;
            stopStream();
            scheduleReconnect(status === 429 ? RATE_LIMIT_RECONNECT_MS : INITIAL_RECONNECT_MS);
          }
        });
        if (disposed) { stopDisconnected(); return; }
        unlisten.push(stopDisconnected);

        const stopRevoked = await listen<RoomStreamEnvelope>('desktop-room-chat-events-revoked', (event) => {
          if (!disposed && belongsToStream(event.payload, targetRoomId, activeStreamId)) markRevoked();
        });
        if (disposed) { stopRevoked(); return; }
        unlisten.push(stopRevoked);

        if (disposed || (!keepBackgroundConnection && document.visibilityState !== 'visible')) {
          removeListeners();
          return;
        }
        const streamId = crypto.randomUUID().toLowerCase();
        activeStreamId = streamId;
        streamRequested = true;
        await callStreamCommand('desktop_start_room_chat_events_stream', streamId);
      } catch (error) {
        if (terminalStatus(error)) markRevoked();
        else {
          stopStream();
          scheduleReconnect();
        }
      } finally {
        connecting = false;
        if (reconnectWhenReady) {
          reconnectWhenReady = false;
          void connect();
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void connect();
      else if (!keepBackgroundConnection) stopStream();
    };

    void connect();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopStream();
    };
  }, [enabled, keepBackgroundConnection, roomId]);
}
