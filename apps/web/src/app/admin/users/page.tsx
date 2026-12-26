import type { Metadata } from 'next';
import { AuthFrame } from '../../auth-frame';
import { AdminUsersPanel } from './admin-users-panel';

export const metadata: Metadata = {
  title: 'User sessions — Watch',
  robots: { index: false, follow: false },
};

export default function AdminUsersPage() {
  return (
    <AuthFrame title="User sessions" description="Search accounts and manage Watch sign-in sessions.">
      <AdminUsersPanel />
    </AuthFrame>
  );
}
