'use client';

import { useEffect, useState } from 'react';
import { readConversationList } from '../../../../../packages/contracts/direct-messages';

export function useDirectCallPeer(conversationId: string | null) {
  const [peer, setPeer] = useState<{ conversationId: string; name: string } | null>(null);
  useEffect(() => {
    if (!conversationId) return;
    const controller = new AbortController();
    void fetch('/api/direct-messages/conversations', {
      credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return;
      const conversations = readConversationList(await response.json() as unknown);
      const match = conversations?.find((item) => item.id === conversationId);
      if (!controller.signal.aborted && match) setPeer({ conversationId, name: match.peer.displayName });
    }).catch(() => undefined);
    return () => controller.abort();
  }, [conversationId]);
  return peer?.conversationId === conversationId ? peer.name : null;
}
