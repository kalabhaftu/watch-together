'use client';

import { useEffect, useRef } from 'react';
import { playNotificationSound, useNotificationAudio } from '../../ui/use-notification-audio';
import type { ChatMessage } from './room-chat-contracts';

export function useRoomChatSoundPreference() {
  return useNotificationAudio();
}

export function useRoomChatSound(roomId: string, messages: ChatMessage[], accountId: string | null | undefined,
  live: boolean, preference: ReturnType<typeof useRoomChatSoundPreference>, viewingChat: boolean) {
  const baseline = useRef<{ room: string; sequence: number } | null>(null);
  const wasLive = useRef(false);
  useEffect(() => {
    const sequence = messages.reduce((max, item) => Math.max(max, item.sequence), 0);
    const previous = baseline.current;
    baseline.current = { room: roomId, sequence: Math.max(previous?.room === roomId ? previous.sequence : 0, sequence) };
    const alreadyLive = wasLive.current;
    wasLive.current = live;
    if (!preference.enabled || !live || !alreadyLive || !accountId || !previous || previous.room !== roomId ||
      (viewingChat && document.visibilityState === 'visible' && document.hasFocus()) ||
      !messages.some(item => item.sequence > previous.sequence && item.sender.userId !== accountId && !item.deletedAt)) return;
    playNotificationSound();
  }, [accountId, preference.enabled, live, messages, roomId, viewingChat]);
}
