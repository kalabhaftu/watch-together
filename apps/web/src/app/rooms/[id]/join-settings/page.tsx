import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../../../auth-frame';
import { RoomJoinSettings } from './room-join-settings';

export const metadata: Metadata = { title: 'Room join settings — Watch' };

export default async function RoomJoinSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthFrame title="Room join settings" description="Choose who can join this room.">
      <RoomJoinSettings key={id} roomId={id} />
      <Link className="button-secondary" href={`/rooms/${encodeURIComponent(id)}`}>Back to room</Link>
    </AuthFrame>
  );
}
