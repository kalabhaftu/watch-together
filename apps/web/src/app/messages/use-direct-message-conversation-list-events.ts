'use client';

import { useEffect } from 'react';
import { readDirectMessageMessagesChangedEvent } from '../../../../../packages/contracts/direct-messages';
import { DirectMessageEventStream } from '../realtime/direct-message-event-stream';
import { createClosedEventSourceRecovery } from '../realtime/closed-event-source-recovery';

const MAX_EVENT_LENGTH = 512;

function readEventData(event: Event): unknown {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string' || event.data.length > MAX_EVENT_LENGTH) return null;
  try {
    return JSON.parse(event.data) as unknown;
  } catch {
    return null;
  }
}

export function useDirectMessageConversationListEvents({
  enabled,
  onMessagesChanged,
}: {
  enabled: boolean;
  onMessagesChanged(): void;
}) {
  useEffect(() => {
    if (!enabled) return;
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
      source = new DirectMessageEventStream();
      const current = source;
      recovery.watch(current, () => {
        if (disposed || source !== current) return;
        current.close();
        source = null;
        connect();
      });
      current.onopen = () => { if (!disposed && source === current) onMessagesChanged(); };
      current.addEventListener('messages-changed', (event) => {
        if (disposed || source !== current) return;
        if (readDirectMessageMessagesChangedEvent(readEventData(event))) onMessagesChanged();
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
  }, [enabled, onMessagesChanged]);
}
