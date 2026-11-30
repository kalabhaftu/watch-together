import type { Metadata } from 'next';
import { AuthFrame } from '../../auth-frame';
import { RoomDetailView } from './room-detail-view';

export const metadata: Metadata = { title: 'Room — Watch' };

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthFrame
      presence
      roomId={id}
      eyebrow="Private room"
      title="Room details."
      description="Membership, chat and invitations are checked by the service. Media loads directly in each member’s browser from the shared URL."
    >
      <RoomDetailView roomId={id} />
    </AuthFrame>
  );
}
