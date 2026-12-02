'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readRoomTypingEvent, type RoomTypingEvent } from '../../../../../../packages/contracts/room-messages';
import { roomRequest } from '../../room-request';

const TYPING_IDLE_MS = 2_500;
const TYPING_REFRESH_MS = 3_000;
const TYPING_DISPLAY_MS = 6_000;

export function useRoomChatTyping({ roomId, disabled }: { roomId: string; disabled: boolean }) {
  const [typingUsers, setTypingUsers] = useState<RoomTypingEvent[]>([]);
  const isTypingRef = useRef(false);
  const stopTimerRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const displayTimersRef = useRef(new Map<string, number>());
  const publishQueueRef = useRef<Promise<void>>(Promise.resolve());

  const sendTypingState = useCallback((isTyping: boolean) => {
    const path = `/api/rooms/${encodeURIComponent(roomId)}/chat/typing`;
    publishQueueRef.current = publishQueueRef.current
      .catch(() => undefined)
      .then(() => roomRequest(path, 'POST', { isTyping }))
      .then(() => undefined, () => undefined);
  }, [roomId]);

  const publishTyping = useCallback((isTyping: boolean) => {
    if (isTypingRef.current === isTyping) return;
    isTypingRef.current = isTyping;
    sendTypingState(isTyping);
  }, [sendTypingState]);

  const stopTyping = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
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
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current);
    stopTimerRef.current = window.setTimeout(stopTyping, TYPING_IDLE_MS);
  }, [disabled, publishTyping, sendTypingState, stopTyping]);

  const handleTypingEvent = useCallback((value: unknown) => {
    const event = readRoomTypingEvent(value);
    if (!event) return;
    const previousTimer = displayTimersRef.current.get(event.userId);
    if (previousTimer !== undefined) window.clearTimeout(previousTimer);
    if (!event.isTyping) {
      displayTimersRef.current.delete(event.userId);
      setTypingUsers((current) => current.filter((user) => user.userId !== event.userId));
      return;
    }

    setTypingUsers((current) => [...current.filter((user) => user.userId !== event.userId), event]);
    const timer = window.setTimeout(() => {
      displayTimersRef.current.delete(event.userId);
      setTypingUsers((current) => current.filter((user) => user.userId !== event.userId));
    }, TYPING_DISPLAY_MS);
    displayTimersRef.current.set(event.userId, timer);
  }, []);

  useEffect(() => {
    if (!disabled) return;
    stopTyping();
    for (const timer of displayTimersRef.current.values()) window.clearTimeout(timer);
    displayTimersRef.current.clear();
    setTypingUsers([]);
  }, [disabled, stopTyping]);

  useEffect(() => () => {
    stopTyping();
    for (const timer of displayTimersRef.current.values()) window.clearTimeout(timer);
    displayTimersRef.current.clear();
  }, [stopTyping]);

  return { typingUsers, handleDraftChange, handleTypingEvent, stopTyping };
}
