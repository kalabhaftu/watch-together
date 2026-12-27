import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { AdminStorageLimitPanel } from './admin-storage-limit-panel';

export const metadata: Metadata = {
  title: 'Storage limit — Watch',
  robots: { index: false, follow: false },
};

export default function AdminStorageLimitPage() {
  return (
    <AdminFrame title="Storage limit" description="Manage the tracked media-library storage limit.">
      <AdminStorageLimitPanel />
    </AdminFrame>
  );
}
