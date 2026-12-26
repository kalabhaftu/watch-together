import type { Metadata } from 'next';
import { AuthFrame } from '../../../auth-frame';
import { RoomScreenings } from './room-screenings';

export const metadata: Metadata = { title: 'Room screenings — Watch' };

export default async function RoomScreeningsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthFrame presence roomId={id} title="Room screenings">
      <RoomScreenings key={id} roomId={id} />
    </AuthFrame>
  );
}
