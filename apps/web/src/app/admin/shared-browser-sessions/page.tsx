import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { AdminBrowserSessionsPanel } from './admin-browser-sessions-panel';

export const metadata: Metadata = {
  title: 'Shared-browser administration — Watch',
  robots: { index: false, follow: false },
};

export default function AdminBrowserSessionsPage() {
  return (
    <AdminFrame title="Shared-browser sessions" description="Restricted platform session management.">
      <AdminBrowserSessionsPanel />
    </AdminFrame>
  );
}
