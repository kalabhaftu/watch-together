import { useEffect, useRef, type RefObject } from 'react';
import type { RoomMessage } from '../../../packages/contracts/room-messages';
import { markDesktopRoomMessageRead } from './desktop-room-message-reads-client';

/** Mark through the latest message only while the chat is visible and focused. */
export function useDesktopRoomMessageReadPosition(
  roomId: string, accountId: string, messages: readonly RoomMessage[], enabled: boolean,
  listRef: RefObject<HTMLDivElement | null>,
) {
  const saved = useRef<{ key: string; sequence: number; sentAt: number } | null>(null);
  useEffect(() => {
    const list = listRef.current;
    const latest = [...messages].reverse().find((message) => !message.deletedAt);
    if (!enabled || !accountId || !list || !latest) return;
    const key = `${roomId}:${accountId}`;
    let active = true;
    let sending = false;
    let timer: number | undefined;
    const atLatest = () => {
      const rect = list.getBoundingClientRect();
      return document.visibilityState === 'visible' && document.hasFocus() &&
        rect.width > 0 && rect.bottom > 0 && rect.bottom <= window.innerHeight + 1 &&
        list.scrollHeight - list.clientHeight - list.scrollTop < 48;
    };
    const schedule = (delay = 700) => {
      if (!active || sending || !atLatest() || (saved.current?.key === key && saved.current.sequence >= latest.sequence)) return;
      if (timer !== undefined) window.clearTimeout(timer);
      const elapsed = saved.current?.key === key ? Date.now() - saved.current.sentAt : Infinity;
      timer = window.setTimeout(() => { timer = undefined; void send(); }, Math.max(delay, 2_000 - elapsed));
    };
    const send = async () => {
      if (!active || sending || !atLatest()) return;
      sending = true;
      let retry = false;
      try {
        const position = await markDesktopRoomMessageRead(roomId, latest.id, accountId);
        if (active && position.sequence >= latest.sequence) {
          saved.current = { key, sequence: latest.sequence, sentAt: Date.now() };
        }
      } catch (error) {
        const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
        retry = typeof status !== 'number' || status === 429 || status >= 500;
      } finally {
        sending = false;
        if (retry) schedule(10_000);
      }
    };
    const activity = () => schedule();
    list.addEventListener('scroll', activity, { passive: true });
    window.addEventListener('scroll', activity, { passive: true, capture: true });
    window.addEventListener('focus', activity);
    document.addEventListener('visibilitychange', activity);
    schedule();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
      list.removeEventListener('scroll', activity);
      window.removeEventListener('scroll', activity, true);
      window.removeEventListener('focus', activity);
      document.removeEventListener('visibilitychange', activity);
    };
  }, [accountId, enabled, listRef, messages, roomId]);
}
