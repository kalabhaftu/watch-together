'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DirectMessageTypingEvent } from '../../../../../packages/contracts/direct-messages';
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

  const handleTypingEvent = useCallback((event: DirectMessageTypingEvent) => {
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
    if (disabled) return;
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') stopTyping();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [disabled, stopTyping]);

  useEffect(() => {
    if (!disabled) return;
    stopTyping();
    clearTypingUser();
  }, [clearTypingUser, disabled, stopTyping]);

  useEffect(() => {
    clearTypingUser();
  }, [clearTypingUser, conversationId]);

  useEffect(() => () => {
    stopTyping();
    if (displayTimerRef.current !== null) window.clearTimeout(displayTimerRef.current);
  }, [stopTyping]);

  return { typingUser, handleDraftChange, handleTypingEvent, stopTyping };
}
