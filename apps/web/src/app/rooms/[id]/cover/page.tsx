import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AuthFrame } from '../../../auth-frame';
import { RoomCoverSettings } from './room-cover-settings';

export const metadata: Metadata = { title: 'Room cover — Watch' };

export default async function RoomCoverPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id)) notFound();
  return <AuthFrame title="Room cover" description="View or change the room cover image.">
    <RoomCoverSettings key={id} roomId={id} />
    <Link className="button-secondary" href={`/rooms/${id}`}>Back to room</Link>
  </AuthFrame>;
}
