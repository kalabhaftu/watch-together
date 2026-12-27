import type { Metadata } from 'next';
import { AdminFrame } from './admin-frame';
import { AdminOverviewPanel } from './admin-overview-panel';

export const metadata: Metadata = {
  title: 'Administration overview — Watch',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <AdminFrame title="Administration overview" description="Restricted service overview and administration tools.">
      <AdminOverviewPanel />
    </AdminFrame>
  );
}
