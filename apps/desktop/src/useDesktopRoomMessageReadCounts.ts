import { useEffect, useMemo, useState } from 'react';
import type { RoomMessage } from '../../../packages/contracts/room-messages';
import { readDesktopRoomMessageReceipts } from './desktop-room-message-reads-client';

const EMPTY: ReadonlyMap<string, number> = new Map();

export function useDesktopRoomMessageReadCounts(roomId: string, accountId: string, messages: readonly RoomMessage[], enabled: boolean) {
  const key = `${roomId}:${accountId}`;
  const [result, setResult] = useState<{ key: string; counts: ReadonlyMap<string, number> } | null>(null);
  const ids = useMemo(() => messages.filter((message) => message.sender.userId.toLowerCase() === accountId.toLowerCase() && !message.deletedAt)
    .slice(-50).map((message) => message.id), [accountId, messages]);
  const idKey = ids.join(',');
  useEffect(() => {
    setResult(null);
    if (!enabled || !accountId || !idKey) return;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (!active || pending || document.visibilityState !== 'visible') return;
      pending = true;
      try {
        const receipts = await readDesktopRoomMessageReceipts(roomId, idKey.split(','), accountId);
        if (active) setResult({ key, counts: new Map(receipts.map((item) => [item.messageId.toLowerCase(), item.readCount])) });
      } catch { /* Retry on the next refresh. */ }
      finally { pending = false; }
    };
    const onVisible = () => { void refresh(); };
    void refresh();
    const timer = window.setInterval(onVisible, 15_000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [accountId, enabled, idKey, key, roomId]);
  return enabled && result?.key === key ? result.counts : EMPTY;
}
