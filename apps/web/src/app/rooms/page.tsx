import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { RoomDashboard } from './room-dashboard';

export const metadata: Metadata = { title: 'Rooms — Watch' };

export default function RoomsPage() {
  return (
    <AuthFrame presence title="Rooms">
      <RoomDashboard />
    </AuthFrame>
  );
}
