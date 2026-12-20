import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { NotificationsDashboard } from './notifications-dashboard';

export const metadata: Metadata = { title: 'Notifications — Watch' };

export default function NotificationsPage() {
  return (
    <AuthFrame title="Notifications">
      <NotificationsDashboard />
    </AuthFrame>
  );
}
