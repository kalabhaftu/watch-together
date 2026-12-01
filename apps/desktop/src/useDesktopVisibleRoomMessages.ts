import { useEffect, useRef, useState, type RefObject } from 'react';

const PREFETCH_MARGIN_PX = 240;
const FALLBACK_MESSAGE_LIMIT = 50;

export function useDesktopVisibleRoomMessages(
  roomId: string,
  listRef: RefObject<HTMLDivElement | null>,
): string[] {
  const [visibleMessageIds, setVisibleMessageIds] = useState<string[]>([]);
  const visibleIdsRef = useRef(new Set<string>());

  useEffect(() => {
    const list = listRef.current;
    visibleIdsRef.current = new Set();
    setVisibleMessageIds([]);
    if (!list) return;

    const readRows = () => Array.from(list.querySelectorAll<HTMLElement>('[data-reaction-message-id]'));
    if (typeof IntersectionObserver === 'undefined') {
      const recentIds = readRows()
        .map((row) => row.dataset.reactionMessageId)
        .filter((messageId): messageId is string => Boolean(messageId))
        .slice(-FALLBACK_MESSAGE_LIMIT);
      visibleIdsRef.current = new Set(recentIds);
      setVisibleMessageIds(recentIds);
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      const next = new Set(visibleIdsRef.current);
      let changed = false;
      for (const entry of entries) {
        const messageId = (entry.target as HTMLElement).dataset.reactionMessageId;
        if (!messageId) continue;
        if (entry.isIntersecting && !next.has(messageId)) {
          next.add(messageId);
          changed = true;
        } else if (!entry.isIntersecting && next.delete(messageId)) {
          changed = true;
        }
      }
      if (changed) {
        visibleIdsRef.current = next;
        setVisibleMessageIds([...next]);
      }
    }, { root: list, rootMargin: `${PREFETCH_MARGIN_PX}px 0px`, threshold: 0 });

    const observeRows = () => {
      for (const row of readRows()) observer.observe(row);
    };
    observeRows();
    const mutations = new MutationObserver(observeRows);
    mutations.observe(list, { childList: true, subtree: true });

    return () => {
      mutations.disconnect();
      observer.disconnect();
      visibleIdsRef.current = new Set();
    };
  }, [listRef, roomId]);

  return visibleMessageIds;
}
