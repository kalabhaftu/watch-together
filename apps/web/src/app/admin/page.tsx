import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { AdminOverviewPanel } from './admin-overview-panel';

export const metadata: Metadata = {
  title: 'Administration overview — Watch',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <AuthFrame title="Administration overview" description="Restricted service overview and administration tools.">
      <AdminOverviewPanel />
    </AuthFrame>
  );
}
