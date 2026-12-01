import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { NotificationsDashboard } from './notifications-dashboard';

export const metadata: Metadata = { title: 'Notifications — Watch' };

export default function NotificationsPage() {
  return (
    <AuthFrame
      eyebrow="Stay in the loop"
      title="Notifications."
      description="See friend requests, direct messages, room mentions, and room invitations; mark updates as read and choose which alerts you receive."
    >
      <NotificationsDashboard />
    </AuthFrame>
  );
}
