'use client';

import { useEffect } from 'react';
import {
  readDirectMessageMessageChangeEvent,
  readDirectMessageMessagesChangedEvent,
  readDirectMessageReadPositionChangedEvent,
  readDirectMessageTypingEvent,
  type DirectMessageMessageChangeEvent,
  type DirectMessageMessagesChangedEvent,
  type DirectMessageReadPositionChangedEvent,
  type DirectMessageTypingEvent,
} from '../../../../../packages/contracts/direct-messages';
import { DirectMessageEventStream } from '../realtime/direct-message-event-stream';
import { createClosedEventSourceRecovery } from '../realtime/closed-event-source-recovery';

const MAX_EVENT_BYTES = 512;

function readEventData(event: Event): unknown {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string' || event.data.length > MAX_EVENT_BYTES) return null;
  try {
    return JSON.parse(event.data) as unknown;
  } catch {
    return null;
  }
}

export function useDirectMessageEvents({
  conversationId,
  disabled,
  onTyping,
  onMessagesChanged,
  onReadPositionChanged,
  onMessageChanged,
  onConnected,
}: {
  conversationId: string | null;
  disabled: boolean;
  onTyping(event: DirectMessageTypingEvent): void;
  onMessagesChanged(event: DirectMessageMessagesChangedEvent): void;
  onReadPositionChanged(event: DirectMessageReadPositionChangedEvent): void;
  onMessageChanged(event: DirectMessageMessageChangeEvent): void;
  onConnected(): void;
}) {
  useEffect(() => {
    if (disabled || !conversationId) return;
    let source: DirectMessageEventStream | null = null;
    let disposed = false;
    const recovery = createClosedEventSourceRecovery();

    const close = () => {
      recovery.cancel();
      source?.close();
      source = null;
    };
    const connect = () => {
      if (disposed || document.visibilityState !== 'visible' || source || (typeof EventSource === 'undefined' && typeof WebSocket === 'undefined')) return;
      source = new DirectMessageEventStream(conversationId);
      const current = source;
      recovery.watch(current, () => {
        if (disposed || source !== current) return;
        current.close();
        source = null;
        connect();
      });
      current.onopen = () => { if (!disposed && source === current) onConnected(); };
      current.addEventListener('typing', (event) => {
        if (disposed || source !== current) return;
        const value = readDirectMessageTypingEvent(readEventData(event));
        if (value) onTyping(value);
      });
      current.addEventListener('messages-changed', (event) => {
        if (disposed || source !== current) return;
        const value = readDirectMessageMessagesChangedEvent(readEventData(event));
        if (value?.conversationId === conversationId) onMessagesChanged(value);
      });
      current.addEventListener('read-position-changed', (event) => {
        if (disposed || source !== current) return;
        const value = readDirectMessageReadPositionChangedEvent(readEventData(event));
        if (value?.conversationId === conversationId) onReadPositionChanged(value);
      });
      current.addEventListener('message-change', (event) => {
        if (disposed || source !== current) return;
        const value = readDirectMessageMessageChangeEvent(readEventData(event));
        if (value?.conversationId === conversationId) onMessageChanged(value);
      });
      current.addEventListener('access-revoked', () => {
        if (source === current) close();
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') connect();
      else close();
    };

    connect();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      close();
    };
  }, [conversationId, disabled, onConnected, onMessageChanged, onMessagesChanged, onReadPositionChanged, onTyping]);
}
