import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readRoomTypingEvent,
  type RoomTypingEvent,
} from '../../../packages/contracts/room-messages';

const TYPING_IDLE_MS = 2_500;
const TYPING_REFRESH_MS = 3_000;
const TYPING_DISPLAY_MS = 6_000;

export function useDesktopRoomChatTyping({ roomId, disabled }: { roomId: string; disabled: boolean }) {
  const [typingUsers, setTypingUsers] = useState<RoomTypingEvent[]>([]);
  const isTypingRef = useRef(false);
  const idleTimerRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const displayTimersRef = useRef(new Map<string, number>());
  const publishQueueRef = useRef<Promise<void>>(Promise.resolve());

  const sendTypingState = useCallback((isTyping: boolean) => {
    publishQueueRef.current = publishQueueRef.current
      .catch(() => undefined)
      .then(() => invoke('desktop_set_room_chat_typing', { roomId, isTyping }))
      .then(() => undefined, () => undefined);
  }, [roomId]);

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

  const clearTypingUsers = useCallback(() => {
    for (const timer of displayTimersRef.current.values()) window.clearTimeout(timer);
    displayTimersRef.current.clear();
    setTypingUsers([]);
  }, []);

  useEffect(() => {
    clearTypingUsers();
  }, [clearTypingUsers, roomId]);

  const handleTypingEvent = useCallback((value: unknown) => {
    const event = readRoomTypingEvent(value);
    if (!event) return;
    const key = event.userId.toLowerCase();
    const previousTimer = displayTimersRef.current.get(key);
    if (previousTimer !== undefined) window.clearTimeout(previousTimer);
    if (!event.isTyping) {
      displayTimersRef.current.delete(key);
      setTypingUsers((current) => current.filter((user) => user.userId.toLowerCase() !== key));
      return;
    }

    setTypingUsers((current) => [...current.filter((user) => user.userId.toLowerCase() !== key), event]);
    const timer = window.setTimeout(() => {
      displayTimersRef.current.delete(key);
      setTypingUsers((current) => current.filter((user) => user.userId.toLowerCase() !== key));
    }, TYPING_DISPLAY_MS);
    displayTimersRef.current.set(key, timer);
  }, []);

  useEffect(() => {
    if (disabled) {
      stopTyping();
      clearTypingUsers();
    }
  }, [clearTypingUsers, disabled, stopTyping]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopTyping();
        clearTypingUsers();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [clearTypingUsers, stopTyping]);

  useEffect(() => () => {
    stopTyping();
    for (const timer of displayTimersRef.current.values()) window.clearTimeout(timer);
    displayTimersRef.current.clear();
  }, [stopTyping]);

  return { typingUsers, handleDraftChange, handleTypingEvent, clearTypingUsers, stopTyping };
}
