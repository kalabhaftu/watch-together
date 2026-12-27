import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { AdminRoomsPanel } from './admin-rooms-panel';

export const metadata: Metadata = {
  title: 'Room administration — Watch',
  robots: { index: false, follow: false },
};

export default function AdminRoomsPage() {
  return (
    <AdminFrame title="Room administration" description="Manage new joins to rooms.">
      <AdminRoomsPanel />
    </AdminFrame>
  );
}
