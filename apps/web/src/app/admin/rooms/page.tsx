import type { Metadata } from 'next';
import { AuthFrame } from '../../auth-frame';
import { AdminRoomsPanel } from './admin-rooms-panel';

export const metadata: Metadata = {
  title: 'Room administration — Watch',
  robots: { index: false, follow: false },
};

export default function AdminRoomsPage() {
  return (
    <AuthFrame title="Room administration" description="Manage new joins to rooms.">
      <AdminRoomsPanel />
    </AuthFrame>
  );
}
