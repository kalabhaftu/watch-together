import type { Metadata } from 'next';
import { AuthFrame } from '../../auth-frame';
import { RoomDetailView } from './room-detail-view';

export const metadata: Metadata = { title: 'Room — Watch' };

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthFrame presence roomId={id} title="Watch room">
      <RoomDetailView key={id} roomId={id} />
    </AuthFrame>
  );
}
