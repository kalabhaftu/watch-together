'use client';

import { useEffect, useMemo, useState } from 'react';
import { readRoomMessageReceipts } from '../../../../../../packages/contracts/room-message-reads';
import type { ChatMessage } from './room-chat-contracts';

const EMPTY_COUNTS: ReadonlyMap<string, number> = new Map();

/** Fetch only the viewer's own message receipts, in one bounded request. */
export function useRoomMessageReadCounts(roomId: string, messages: ChatMessage[], accountId: string | null, enabled: boolean) {
  const key = `${roomId}:${accountId ?? ''}`;
  const [result, setResult] = useState<{ key: string; counts: ReadonlyMap<string, number> } | null>(null);
  const ids = useMemo(() => messages.filter((message) => message.sender.userId === accountId && !message.deletedAt)
    .slice(-50).map((message) => message.id).join(','), [accountId, messages]);

  useEffect(() => {
    setResult(null);
    if (!enabled || !accountId || !ids) return;
    let active = true;
    let request: AbortController | null = null;
    const refresh = async () => {
      if (!active || document.visibilityState !== 'visible' || request) return;
      const controller = new AbortController();
      request = controller;
      try {
        const response = await fetch(`/api/rooms/${roomId}/message-reads?ids=${encodeURIComponent(ids)}`, {
          cache: 'no-store', signal: controller.signal,
        });
        const receipts = response.ok ? readRoomMessageReceipts(await response.json()) : null;
        if (active && receipts) setResult({ key, counts: new Map(receipts.map((receipt) => [receipt.messageId, receipt.readCount])) });
      } catch { /* A later refresh can retry. */ }
      finally { if (request === controller) request = null; }
    };
    const onVisible = () => { void refresh(); };
    void refresh();
    const interval = setInterval(onVisible, 15_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      active = false; request?.abort(); clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible);
    };
  }, [accountId, enabled, ids, key, roomId]);
  return enabled && result?.key === key ? result.counts : EMPTY_COUNTS;
}
