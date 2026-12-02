import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readDirectMessageTypingEvent,
  type DirectMessageTypingEvent,
} from '../../../packages/contracts/direct-messages';

const TYPING_IDLE_MS = 2_500;
const TYPING_REFRESH_MS = 3_000;
const TYPING_DISPLAY_MS = 6_000;
const STREAM_RECONNECT_MS = 2_000;

type DesktopTypingEnvelope = { conversationId?: unknown; event?: unknown };
type DesktopTypingStreamEnvelope = { conversationId?: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function belongsToConversation(value: unknown, conversationId: string): boolean {
  return isRecord(value) && value.conversationId === conversationId;
}

function isTerminalStreamError(value: unknown): boolean {
  return isRecord(value) && [401, 403, 404].includes(Number(value.status));
}

export function useDesktopDirectMessageTyping({
  conversationId,
  disabled,
}: {
  conversationId: string | null;
  disabled: boolean;
}) {
  const [typingUser, setTypingUser] = useState<DirectMessageTypingEvent | null>(null);
  const isTypingRef = useRef(false);
  const idleTimerRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const displayTimerRef = useRef<number | null>(null);
  const publishQueueRef = useRef<Promise<void>>(Promise.resolve());
  const streamCommandQueueRef = useRef<Promise<void>>(Promise.resolve());

  const sendTypingState = useCallback((isTyping: boolean) => {
    if (!conversationId) return;
    publishQueueRef.current = publishQueueRef.current
      .catch(() => undefined)
      .then(() => invoke('desktop_set_direct_message_typing', { conversationId, isTyping }))
      .then(() => undefined, () => undefined);
  }, [conversationId]);

  const callStreamCommand = useCallback((command: string, targetConversationId: string) => {
    const request = streamCommandQueueRef.current
      .catch(() => undefined)
      .then(() => invoke(command, { conversationId: targetConversationId }))
      .then(() => undefined);
    streamCommandQueueRef.current = request;
    return request;
  }, []);

  const clearTypingUser = useCallback(() => {
    if (displayTimerRef.current !== null) {
      window.clearTimeout(displayTimerRef.current);
      displayTimerRef.current = null;
    }
    setTypingUser(null);
  }, []);

  const handleTypingEvent = useCallback((value: unknown) => {
    const event = readDirectMessageTypingEvent(value);
    if (!event) return;
    if (displayTimerRef.current !== null) window.clearTimeout(displayTimerRef.current);
    displayTimerRef.current = null;
    if (!event.isTyping) {
      setTypingUser(null);
      return;
    }
    setTypingUser(event);
    displayTimerRef.current = window.setTimeout(() => {
      displayTimerRef.current = null;
      setTypingUser(null);
    }, TYPING_DISPLAY_MS);
  }, []);

  const publishTyping = useCallback((isTyping: boolean) => {
    if (isTypingRef.current === isTyping) return;
    isTypingRef.current = isTyping;
    sendTypingState(isTyping);
  }, [sendTypingState]);

  const stopTyping = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (refreshTimerRef.current !== null) {
      window.clearInterval(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    publishTyping(false);
  }, [publishTyping]);

  const handleDraftChange = useCallback((draft: string) => {
    if (disabled || !draft.trim()) {
      stopTyping();
      return;
    }
    if (!isTypingRef.current) {
      refreshTimerRef.current = window.setInterval(() => sendTypingState(true), TYPING_REFRESH_MS);
    }
    publishTyping(true);
    if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(stopTyping, TYPING_IDLE_MS);
  }, [disabled, publishTyping, sendTypingState, stopTyping]);

  useEffect(() => {
    if (disabled || !conversationId) {
      stopTyping();
      clearTypingUser();
      return;
    }

    let disposed = false;
    let connecting = false;
    let reconnectWhenReady = false;
    let streamRequested = false;
    let accessRevoked = false;
    let reconnectTimer: number | null = null;
    let unlisten: Array<() => void> = [];

    const removeListeners = () => {
      unlisten.forEach((unsubscribe) => unsubscribe());
      unlisten = [];
    };
    const stopStream = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (streamRequested) {
        streamRequested = false;
        void callStreamCommand('desktop_stop_direct_message_typing_stream', conversationId).catch(() => undefined);
      }
      removeListeners();
      clearTypingUser();
    };
    const scheduleReconnect = () => {
      if (disposed || accessRevoked || document.visibilityState !== 'visible' || reconnectTimer !== null) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, STREAM_RECONNECT_MS);
    };
    const connect = async () => {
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
        const [stopTypingEvents, stopDisconnectEvents, stopRevokedEvents] = await Promise.all([
          listen<DesktopTypingEnvelope>('desktop-direct-message-typing', (event) => {
            if (!disposed && belongsToConversation(event.payload, conversationId)) {
              handleTypingEvent(event.payload.event);
            }
          }),
          listen<DesktopTypingStreamEnvelope>('desktop-direct-message-typing-disconnected', (event) => {
            if (!disposed && belongsToConversation(event.payload, conversationId)) {
              stopStream();
              scheduleReconnect();
            }
          }),
          listen<DesktopTypingStreamEnvelope>('desktop-direct-message-typing-revoked', (event) => {
            if (!disposed && belongsToConversation(event.payload, conversationId)) {
              accessRevoked = true;
              stopStream();
              stopTyping();
            }
          }),
        ]);
        if (disposed || document.visibilityState !== 'visible') {
          stopTypingEvents();
          stopDisconnectEvents();
          stopRevokedEvents();
          return;
        }
        unlisten = [stopTypingEvents, stopDisconnectEvents, stopRevokedEvents];
        streamRequested = true;
        await callStreamCommand('desktop_start_direct_message_typing_stream', conversationId);
      } catch (error) {
        removeListeners();
        streamRequested = false;
        if (isTerminalStreamError(error)) {
          accessRevoked = true;
          stopTyping();
        } else {
          clearTypingUser();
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
      else {
        stopStream();
        stopTyping();
      }
    };

    void connect();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopStream();
      stopTyping();
    };
  }, [callStreamCommand, clearTypingUser, conversationId, disabled, handleTypingEvent, stopTyping]);

  useEffect(() => () => {
    stopTyping();
    if (displayTimerRef.current !== null) window.clearTimeout(displayTimerRef.current);
  }, [stopTyping]);

  return { typingUser, handleDraftChange, stopTyping };
}
