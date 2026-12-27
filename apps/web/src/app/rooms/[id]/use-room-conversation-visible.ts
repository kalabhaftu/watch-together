'use client';

import { useEffect, useState } from 'react';

export function useRoomConversationVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const conversation = document.getElementById('room-conversation');
    if (!conversation) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const mobile = window.matchMedia('(max-width: 860px)').matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setVisible(entry.isIntersecting && entry.intersectionRatio >= 0.2);
    }, { rootMargin: mobile ? '0px 0px -70px 0px' : '0px', threshold: [0, 0.2] });
    observer.observe(conversation);
    return () => observer.disconnect();
  }, []);
  return visible;
}
