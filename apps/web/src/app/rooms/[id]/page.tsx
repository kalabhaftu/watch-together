import type { Metadata } from 'next';
import { AuthFrame } from '../../auth-frame';
import { RoomDetailView } from './room-detail-view';

export const metadata: Metadata = { title: 'Room — Watch' };

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthFrame
      eyebrow="Private room"
      title="Room details."
      description="Membership and invitations are checked by the service. Direct browser playback is wired for compatible media URLs; chat is still in development."
    >
      <RoomDetailView roomId={id} />
    </AuthFrame>
  );
}
