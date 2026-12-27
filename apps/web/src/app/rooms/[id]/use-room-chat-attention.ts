'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from './room-chat-contracts';

export function useRoomChatAttention(roomId: string, messages: ChatMessage[], accountId: string | null,
  loading: boolean, viewingChat: boolean, onCountChange: (count: number) => void) {
  const baseline = useRef<{ room: string; sequence: number } | null>(null);
  const [count, setCount] = useState(0);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const sync = () => setFocused(document.visibilityState === 'visible' && document.hasFocus());
    sync();
    window.addEventListener('focus', sync);
    window.addEventListener('blur', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('blur', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  useEffect(() => {
    if (loading) return;
    const sequence = messages.reduce((max, item) => Math.max(max, item.sequence), 0);
    const previous = baseline.current;
    baseline.current = { room: roomId, sequence: Math.max(previous?.room === roomId ? previous.sequence : 0, sequence) };
    if (viewingChat && focused) { setCount(0); return; }
    if (!previous || previous.room !== roomId || !accountId) return;
    const added = messages.filter(item => item.sequence > previous.sequence && item.sender.userId !== accountId && !item.deletedAt).length;
    if (added) setCount(current => current + added);
  }, [accountId, focused, loading, messages, roomId, viewingChat]);
  useEffect(() => { onCountChange(count); }, [count, onCountChange]);
}
