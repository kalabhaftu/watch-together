import type { Metadata } from 'next';
import { AuthFrame } from '../../auth-frame';
import { AdminServiceHealthPanel } from './admin-service-health-panel';

export const metadata: Metadata = {
  title: 'Service health — Watch',
  robots: { index: false, follow: false },
};

export default function AdminServiceHealthPage() {
  return (
    <AuthFrame title="Service health" description="Restricted database and media-queue diagnostics.">
      <AdminServiceHealthPanel />
    </AuthFrame>
  );
}
