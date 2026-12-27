'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { readRoomMessageReadPosition } from '../../../../../../packages/contracts/room-message-reads';
import type { ChatMessage } from './room-chat-contracts';

/** Advance only when the conversation is visible, focused and at the latest message. */
export function useRoomMessageReadPosition(roomId: string, accountId: string | null, messages: ChatMessage[],
  enabled: boolean, scrollRef: RefObject<HTMLDivElement | null>) {
  const saved = useRef<{ key: string; sequence: number; sentAt: number } | null>(null);

  useEffect(() => {
    if (!enabled || !accountId) return;
    const element = scrollRef.current;
    const latest = messages.reduce<ChatMessage | null>((last, message) =>
      !message.deletedAt && (!last || message.sequence > last.sequence) ? message : last, null);
    if (!element || !latest) return;
    const key = `${roomId}:${accountId}`;
    let active = true;
    let sending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const atLatest = () => document.visibilityState === 'visible' && document.hasFocus() &&
      element.getClientRects().length > 0 && element.scrollHeight - element.clientHeight - element.scrollTop < 48;
    const schedule = (delay = 700) => {
      if (!active || sending || !atLatest() || (saved.current?.key === key && saved.current.sequence >= latest.sequence)) return;
      if (timer) clearTimeout(timer);
      const sinceLast = saved.current?.key === key ? Date.now() - saved.current.sentAt : Infinity;
      timer = setTimeout(() => { void send(); }, Math.max(delay, 2_000 - sinceLast));
    };
    const send = async () => {
      if (!active || !atLatest() || sending) return;
      sending = true;
      let retry = false;
      try {
        const response = await fetch(`/api/rooms/${roomId}/message-reads`, { method: 'POST', cache: 'no-store',
          headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messageId: latest.id, expectedAccountId: accountId }) });
        if (!active) return;
        const position = response.ok ? readRoomMessageReadPosition(await response.json()) : null;
        if (position && position.sequence >= latest.sequence) saved.current = { key, sequence: latest.sequence, sentAt: Date.now() };
        else retry = response.status === 429 || response.status >= 500;
      } catch { retry = true; }
      finally { sending = false; if (retry) schedule(10_000); }
    };
    const onActivity = () => schedule();
    element.addEventListener('scroll', onActivity, { passive: true });
    window.addEventListener('focus', onActivity);
    document.addEventListener('visibilitychange', onActivity);
    schedule();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      element.removeEventListener('scroll', onActivity);
      window.removeEventListener('focus', onActivity);
      document.removeEventListener('visibilitychange', onActivity);
    };
  }, [accountId, enabled, messages, roomId, scrollRef]);
}
