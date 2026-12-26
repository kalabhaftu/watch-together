import type { Metadata } from 'next';
import { AuthFrame } from '../../../auth-frame';
import { RoomMediaPicksPanel } from './room-media-picks-panel';

export const metadata: Metadata = {
  title: 'Room media picks — Watch',
  robots: { index: false, follow: false },
};

export default async function RoomMediaPicksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthFrame presence roomId={id} title="Room media picks" description="Selected items from the room watchlist.">
      <RoomMediaPicksPanel key={id} roomId={id} />
    </AuthFrame>
  );
}
