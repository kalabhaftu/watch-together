import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef } from 'react';
import { isDirectMessageUserId } from '../../../packages/contracts/direct-messages';

const STREAM_RECONNECT_MS = 2_000;
const STREAM_ROUTE_RETRY_MS = 15_000;
const STREAM_RATE_LIMIT_RETRY_MS = 30_000;
const STREAM_MAX_RECONNECT_MS = 30_000;

type DirectMessageStreamEnvelope = {
  accountId?: unknown;
  streamId?: unknown;
  status?: unknown;
};

type DirectMessageMessagesChangedEnvelope = DirectMessageStreamEnvelope & {
  conversationId?: unknown;
};

type DirectMessageReadPositionChangedEnvelope = DirectMessageStreamEnvelope & {
  conversationId?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function belongsToStream(
  value: unknown,
  accountId: string,
  streamId: string | null,
): value is DirectMessageStreamEnvelope {
  if (streamId === null || !isRecord(value)) return false;
  const eventAccountId = value.accountId;
  const eventStreamId = value.streamId;
  return typeof eventAccountId === 'string' && isDirectMessageUserId(eventAccountId) &&
    eventAccountId.toLowerCase() === accountId &&
    typeof eventStreamId === 'string' && isDirectMessageUserId(eventStreamId) &&
    eventStreamId.toLowerCase() === streamId;
}

function isTerminalStreamError(value: unknown): boolean {
  return isRecord(value) && [401, 403, 404].includes(Number(value.status));
}

/**
 * Keeps one account-level native DM event stream active while the app is visible.
 * Events only wake the caller; message history must still be fetched through the API.
 */
export function useDesktopDirectMessageEvents({
  accountId,
  enabled,
  onMessagesChanged,
  onReadPositionChanged,
  onConnected,
}: {
  accountId: string | null;
  enabled: boolean;
  onMessagesChanged: (conversationId: string) => void;
  onReadPositionChanged: (conversationId: string) => void;
  onConnected: () => void;
}): void {
  const commandQueueRef = useRef<Promise<void>>(Promise.resolve());
  const revokedAccountRef = useRef<string | null>(null);
  const onMessagesChangedRef = useRef(onMessagesChanged);
  onMessagesChangedRef.current = onMessagesChanged;
  const onReadPositionChangedRef = useRef(onReadPositionChanged);
  onReadPositionChangedRef.current = onReadPositionChanged;
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;

  useEffect(() => {
    const normalizedAccountId = accountId?.toLowerCase() ?? null;
    if (revokedAccountRef.current !== null && revokedAccountRef.current !== normalizedAccountId) {
      revokedAccountRef.current = null;
    }
    if (!enabled || !accountId || !isDirectMessageUserId(accountId) || revokedAccountRef.current === normalizedAccountId) {
      return;
    }

    const targetAccountId = accountId.toLowerCase();
    let disposed = false;
    let connecting = false;
    let reconnectWhenReady = false;
    let streamRequested = false;
    let activeStreamId: string | null = null;
    let accessRevoked = false;
    let reconnectTimer: number | null = null;
    let reconnectDelayMs = STREAM_RECONNECT_MS;
    let unlisten: Array<() => void> = [];

    const callStreamCommand = (command: string, streamId: string): Promise<void> => {
      const request = commandQueueRef.current
        .catch(() => undefined)
        .then(() => invoke(command, { accountId: targetAccountId, streamId }))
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
        void callStreamCommand('desktop_stop_direct_message_events_stream', streamId).catch(() => undefined);
      }
      streamRequested = false;
      removeListeners();
    };

    const scheduleReconnect = (minimumDelay = STREAM_RECONNECT_MS) => {
      if (disposed || accessRevoked || document.visibilityState !== 'visible' || reconnectTimer !== null) return;
      const delay = Math.max(reconnectDelayMs, minimumDelay);
      reconnectDelayMs = Math.min(delay * 2, STREAM_MAX_RECONNECT_MS);
      const jitter = Math.random() * Math.max(0, Math.min(delay * 0.2, STREAM_MAX_RECONNECT_MS - delay));
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delay + jitter);
    };

    const markRevoked = () => {
      accessRevoked = true;
      revokedAccountRef.current = targetAccountId;
      stopStream();
    };

    const connect = async (): Promise<void> => {
      if (disposed || accessRevoked || document.visibilityState !== 'visible') return;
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
        const stopMessagesChanged = await listen<DirectMessageMessagesChangedEnvelope>(
          'desktop-direct-message-messages-changed',
          (event) => {
            const payload = event.payload;
            if (
              disposed ||
              !belongsToStream(payload, targetAccountId, activeStreamId) ||
              typeof payload.conversationId !== 'string' ||
              !isDirectMessageUserId(payload.conversationId)
            ) return;
            try {
              onMessagesChangedRef.current(payload.conversationId.toLowerCase());
            } catch {
              // A consumer callback must not interrupt native event processing.
            }
          },
        );
        if (disposed) { stopMessagesChanged(); return; }
        unlisten.push(stopMessagesChanged);

        const stopReadPositionChanged = await listen<DirectMessageReadPositionChangedEnvelope>(
          'desktop-direct-message-read-position-changed',
          (event) => {
            const payload = event.payload;
            if (
              disposed ||
              !belongsToStream(payload, targetAccountId, activeStreamId) ||
              typeof payload.conversationId !== 'string' ||
              !isDirectMessageUserId(payload.conversationId)
            ) return;
            try {
              onReadPositionChangedRef.current(payload.conversationId.toLowerCase());
            } catch {
              // A consumer callback must not interrupt native event processing.
            }
          },
        );
        if (disposed) { stopReadPositionChanged(); return; }
        unlisten.push(stopReadPositionChanged);

        const stopConnected = await listen<DirectMessageStreamEnvelope>(
          'desktop-direct-message-events-connected',
          (event) => {
            if (!disposed && belongsToStream(event.payload, targetAccountId, activeStreamId)) {
              reconnectDelayMs = STREAM_RECONNECT_MS;
              try {
                onConnectedRef.current();
              } catch {
                // A consumer callback must not interrupt native event processing.
              }
            }
          },
        );
        if (disposed) { stopConnected(); return; }
        unlisten.push(stopConnected);

        const stopDisconnected = await listen<DirectMessageStreamEnvelope>(
          'desktop-direct-message-events-disconnected',
          (event) => {
            if (!disposed && belongsToStream(event.payload, targetAccountId, activeStreamId)) {
              stopStream();
              const status = isRecord(event.payload) ? Number(event.payload.status) : 0;
              if (status === 429) reconnectDelayMs = Math.max(reconnectDelayMs, STREAM_RATE_LIMIT_RETRY_MS);
              else if (status === 404) reconnectDelayMs = Math.max(reconnectDelayMs, STREAM_ROUTE_RETRY_MS);
              scheduleReconnect();
            }
          },
        );
        if (disposed) { stopDisconnected(); return; }
        unlisten.push(stopDisconnected);

        const stopRevoked = await listen<DirectMessageStreamEnvelope>(
          'desktop-direct-message-events-revoked',
          (event) => {
            if (!disposed && belongsToStream(event.payload, targetAccountId, activeStreamId)) markRevoked();
          },
        );
        if (disposed) { stopRevoked(); return; }
        unlisten.push(stopRevoked);

        if (disposed || document.visibilityState !== 'visible') {
          removeListeners();
          return;
        }

        const streamId = crypto.randomUUID().toLowerCase();
        if (!isDirectMessageUserId(streamId)) throw new Error('Generated invalid direct-message stream ID');
        activeStreamId = streamId;
        streamRequested = true;
        await callStreamCommand('desktop_start_direct_message_events_stream', streamId);
      } catch (error) {
        stopStream();
        if (isTerminalStreamError(error)) {
          markRevoked();
        } else {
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
      else stopStream();
    };

    void connect();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopStream();
    };
  }, [accountId, enabled]);
}
