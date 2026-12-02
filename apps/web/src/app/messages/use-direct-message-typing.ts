'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readDirectMessageTypingEvent,
  type DirectMessageTypingEvent,
} from '../../../../../packages/contracts/direct-messages';
import { directMessagesRequest } from './messages-client';

const TYPING_IDLE_MS = 2_500;
const TYPING_REFRESH_MS = 3_000;
const TYPING_DISPLAY_MS = 6_000;

function typingPath(conversationId: string) {
  return `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/typing`;
}

export function useDirectMessageTyping({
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

  const sendTypingState = useCallback((isTyping: boolean) => {
    if (!conversationId) return;
    publishQueueRef.current = publishQueueRef.current
      .catch(() => undefined)
      .then(() => directMessagesRequest(typingPath(conversationId), 'POST', { isTyping }))
      .then(() => undefined, () => undefined);
  }, [conversationId]);

  const clearTypingUser = useCallback(() => {
    if (displayTimerRef.current !== null) {
      window.clearTimeout(displayTimerRef.current);
      displayTimerRef.current = null;
    }
    setTypingUser(null);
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

  const handleDraftChange = useCallback((value: string) => {
    if (disabled || !value.trim()) {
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

  useEffect(() => {
    if (disabled || !conversationId) return;
    let source: EventSource | null = null;
    let disposed = false;
    const close = () => {
      source?.close();
      source = null;
      clearTypingUser();
    };
    const connect = () => {
      if (disposed || document.visibilityState !== 'visible' || source) return;
      source = new EventSource(`/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/events`);
      const current = source;
      current.addEventListener('typing', (event) => {
        if (disposed || source !== current) return;
        const data = (event as MessageEvent<string>).data;
        if (typeof data !== 'string' || data.length > 512) return;
        try {
          handleTypingEvent(JSON.parse(data) as unknown);
        } catch {
          // Invalid transient state is ignored; received indicators expire locally.
        }
      });
      current.onerror = () => {
        if (source !== current) return;
        clearTypingUser();
      };
      current.addEventListener('access-revoked', () => {
        if (source !== current) return;
        close();
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') connect();
      else {
        close();
        stopTyping();
      }
    };
    connect();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      close();
    };
  }, [clearTypingUser, conversationId, disabled, handleTypingEvent, stopTyping]);

  useEffect(() => {
    if (!disabled) return;
    stopTyping();
    clearTypingUser();
  }, [clearTypingUser, disabled, stopTyping]);

  useEffect(() => () => {
    stopTyping();
    if (displayTimerRef.current !== null) window.clearTimeout(displayTimerRef.current);
  }, [stopTyping]);

  return { typingUser, handleDraftChange, handleTypingEvent, stopTyping };
}
