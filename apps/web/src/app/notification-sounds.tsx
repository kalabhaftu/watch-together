'use client';

import { useEffect, useRef } from 'react';
import { useViewer } from './viewer';
import { loadCallAwareNotifications as loadNotifications } from '@/lib/direct-calls/notifications-client';
import { directMessagesRequest } from './messages/messages-client';
import { readConversationList } from '../../../../packages/contracts/direct-messages';
import { playNotificationSound, useUnlockNotificationAudio } from './ui/use-notification-audio';

export function NotificationSounds() {
  useUnlockNotificationAudio();
  const viewer = useViewer();
  const accountId = viewer?.id;
  const baseline = useRef<{ account: string; messages: number | null; notifications: Map<string, number> | null } | null>(null);
  useEffect(() => {
    if (!accountId) { baseline.current = null; return; }
    const state = { account: accountId, messages: null as number | null, notifications: null as Map<string, number> | null };
    baseline.current = state;
    let active = true;
    async function refreshMessages() {
      try {
        const result = await directMessagesRequest('/api/direct-messages/conversations', 'GET');
        const list = readConversationList(result);
        if (!active || !list) return;
        const count = list.reduce((sum, item) => sum + item.unreadCount, 0);
        if (state.messages !== null && count > state.messages) playNotificationSound();
        state.messages = count;
      } catch { /* Retry on the next event. */ }
    }
    async function refreshNotifications() {
      try {
        const page = await loadNotifications(1);
        if (!active) return;
        const unread = new Map(page.items.filter(item => item.readAt === null && item.kind !== 'direct_message')
          .map(item => [item.id, item.unreadCount]));
        if (state.notifications && [...unread].some(([id, count]) => count > (state.notifications?.get(id) ?? 0))) {
          playNotificationSound();
        }
        state.notifications = unread;
      } catch { /* The next refresh will retry. */ }
    }
    void refreshMessages();
    void refreshNotifications();
    const source = new EventSource('/api/direct-messages/events');
    source.addEventListener('messages-changed', () => { void refreshMessages(); void refreshNotifications(); });
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refreshNotifications(); }, 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible') { void refreshMessages(); void refreshNotifications(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; source.close(); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [accountId]);
  return null;
}
