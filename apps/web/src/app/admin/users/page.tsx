import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { AdminUsersPanel } from './admin-users-panel';

export const metadata: Metadata = {
  title: 'User sessions — Watch',
  robots: { index: false, follow: false },
};

export default function AdminUsersPage() {
  return (
    <AdminFrame title="User sessions" description="Search accounts and manage Watch sign-in sessions.">
      <AdminUsersPanel />
    </AdminFrame>
  );
}
