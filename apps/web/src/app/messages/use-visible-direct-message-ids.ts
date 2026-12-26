'use client';

import { useEffect, useState, type RefObject } from 'react';
import { isDirectMessageReactionMessageId } from '../../../../../packages/contracts/direct-message-reactions';

export function useVisibleDirectMessageIds(
  listRef: RefObject<HTMLOListElement | null>,
  conversationId: string | null,
  enabled: boolean,
): readonly string[] {
  const [selection, setSelection] = useState<{ conversationId: string; ids: string[] } | null>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!enabled || !conversationId || !list) return;
    const observed = new Set<Element>();
    const visible = new Set<Element>();
    let last = '';
    const publish = () => {
      const ids = Array.from(visible, (element) => (element as HTMLElement).dataset.virtualKey ?? '')
        .filter(isDirectMessageReactionMessageId).slice(0, 100);
      const key = ids.join(',');
      if (key === last) return;
      last = key;
      setSelection({ conversationId, ids });
    };
    const intersection = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      publish();
    }, { root: list });
    const synchronize = () => {
      const rows = new Set(Array.from(list.children).filter((element) => element instanceof HTMLElement && element.dataset.virtualKey));
      for (const row of observed) {
        if (rows.has(row)) continue;
        intersection?.unobserve(row);
        observed.delete(row);
        visible.delete(row);
      }
      for (const row of rows) {
        if (observed.has(row)) continue;
        observed.add(row);
        if (intersection) intersection.observe(row);
        else visible.add(row);
      }
      publish();
    };
    const mutations = new MutationObserver(synchronize);
    mutations.observe(list, { childList: true });
    synchronize();
    return () => { mutations.disconnect(); intersection?.disconnect(); };
  }, [listRef, conversationId, enabled]);

  return enabled && selection?.conversationId === conversationId ? selection.ids : [];
}
