'use client';

import { useEffect, useRef, useState } from 'react';
import {
  readRoomMessageMutationEvent,
  readRoomMessagesChangedEvent,
} from '../../../../../../packages/contracts/room-messages';
import { notifyRoomMessageReadsChanged } from './room-message-read-events';
import { RoomEventStream } from '../../realtime/room-event-stream';
import { createClosedEventSourceRecovery } from '../../realtime/closed-event-source-recovery';

const FALLBACK_POLL_INTERVAL_MS = 60_000;
type StreamState = 'connecting' | 'live' | 'reconnecting' | 'fallback' | 'paused';

export function useRoomChatLiveUpdates({
  roomId,
  refresh,
  refreshKnownMessages,
  refreshActiveSearch,
  refreshPins,
  signedOut,
  accessRevoked,
  markAccessRevoked,
  handleReactionEvent,
  handleTypingEvent,
  keepBackgroundConnection = false,
}: {
  roomId: string;
  refresh(initial?: boolean): Promise<void>;
  refreshKnownMessages(): Promise<void>;
  refreshActiveSearch(): Promise<void>;
  refreshPins(): Promise<void>;
  signedOut: boolean;
  accessRevoked: boolean;
  markAccessRevoked(): void;
  handleReactionEvent(): void;
  handleTypingEvent(value: unknown): void;
  keepBackgroundConnection?: boolean;
}) {
  const [streamState, setStreamState] = useState<StreamState>('connecting');
  const refreshActiveSearchRef = useRef(refreshActiveSearch);
  const refreshPinsRef = useRef(refreshPins);

  useEffect(() => {
    refreshActiveSearchRef.current = refreshActiveSearch;
  }, [refreshActiveSearch]);

  useEffect(() => {
    refreshPinsRef.current = refreshPins;
  }, [refreshPins]);

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  useEffect(() => {
    if (signedOut || accessRevoked) {
      setStreamState('paused');
      return;
    }

    let source: RoomEventStream | null = null;
    let disposed = false;
    const recovery = createClosedEventSourceRecovery();

    const closeStream = () => {
      recovery.cancel();
      source?.close();
      source = null;
    };

    const openStream = () => {
      if (disposed || signedOut || accessRevoked) return;
      if (document.visibilityState !== 'visible' && !keepBackgroundConnection) {
        setStreamState('paused');
        return;
      }
      if (typeof EventSource === 'undefined' && typeof WebSocket === 'undefined') {
        setStreamState('fallback');
        return;
      }
      if (source) return;

      setStreamState('connecting');
      source = new RoomEventStream(roomId);
      const stream = source;
      recovery.watch(stream, () => {
        if (disposed || source !== stream) return;
        stream.close();
        source = null;
        openStream();
      });
      stream.onopen = () => {
        if (disposed || source !== stream || signedOut || accessRevoked) return;
        notifyRoomMessageReadsChanged(roomId);
        // Reactions may have changed while the stream was disconnected.
        handleReactionEvent();
        // The database cursor is the recovery point; SSE event IDs are process-local.
        void refresh().then(refreshKnownMessages).then(() => {
          if (!disposed && source === stream) setStreamState('live');
          return Promise.all([
          refreshActiveSearchRef.current(),
          refreshPinsRef.current(),
          ]);
        });
      };
      stream.onerror = () => {
        if (!disposed && source === stream && !signedOut && !accessRevoked) {
          setStreamState('reconnecting');
        }
      };
      stream.addEventListener('messages', (event) => {
        if (disposed || source !== stream) return;
        const data = (event as MessageEvent<string>).data;
        if (typeof data !== 'string' || data.length > 256) return;
        try {
          const payload: unknown = JSON.parse(data);
          if (readRoomMessagesChangedEvent(payload)) {
            void refresh().then(() => refreshActiveSearchRef.current());
          }
        } catch {
          // Ignore malformed transient notifications; the slow delta poll recovers messages.
        }
      });
      stream.addEventListener('message-change', (event) => {
        if (disposed || source !== stream) return;
        const data = (event as MessageEvent<string>).data;
        if (typeof data !== 'string' || data.length > 256) return;
        try {
          const mutation = readRoomMessageMutationEvent(JSON.parse(data) as unknown);
          if (mutation) {
            void Promise.all([
              refreshKnownMessages(),
              refreshActiveSearchRef.current(),
              refreshPinsRef.current(),
            ]);
          }
        } catch {
          // Ignore malformed transient notifications; the next visible sync reconciles loaded rows.
        }
      });
      stream.addEventListener('message-reactions', () => {
        if (disposed || source !== stream) return;
        handleReactionEvent();
      });
      stream.addEventListener('message-reads', () => {
        if (disposed || source !== stream) return;
        notifyRoomMessageReadsChanged(roomId);
      });
      stream.addEventListener('typing', (event) => {
        if (disposed || source !== stream) return;
        const data = (event as MessageEvent<string>).data;
        if (typeof data !== 'string' || data.length > 512) return;
        try {
          handleTypingEvent(JSON.parse(data) as unknown);
        } catch {
          // Ignore malformed transient events; typing state expires locally.
        }
      });
      stream.addEventListener('access-revoked', () => {
        if (disposed || source !== stream) return;
        markAccessRevoked();
        setStreamState('paused');
        closeStream();
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        openStream();
        void refresh().then(refreshKnownMessages).then(() => Promise.all([
          refreshActiveSearchRef.current(),
          refreshPinsRef.current(),
        ]).then(() => undefined));
      } else if (!keepBackgroundConnection) {
        closeStream();
        setStreamState('paused');
      }
    };

    openStream();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refresh().then(refreshKnownMessages).then(() => Promise.all([
          refreshActiveSearchRef.current(),
          refreshPinsRef.current(),
        ]).then(() => undefined));
      }
    }, FALLBACK_POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      closeStream();
    };
  }, [accessRevoked, handleReactionEvent, handleTypingEvent, keepBackgroundConnection, markAccessRevoked, refresh, refreshKnownMessages, roomId, signedOut]);

  return streamState;
}
