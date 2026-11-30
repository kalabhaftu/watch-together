import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { RoomDashboard } from './room-dashboard';

export const metadata: Metadata = { title: 'Rooms — Watch' };

export default function RoomsPage() {
  return (
    <AuthFrame
      presence
      eyebrow="Your private spaces"
      title="Watch rooms."
      description="Create a room for the people you invite. Rooms stay private; a valid invitation is required to join."
    >
      <RoomDashboard />
    </AuthFrame>
  );
}
