import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { CreateRoomFromVideo } from './create-room-from-video';

export const metadata: Metadata = { title: 'Create a room with a video — Watch' };

export default async function CreatePage({ searchParams }: {
  searchParams: Promise<{ video?: string | string[] }>;
}) {
  const { video } = await searchParams;
  const initialVideo = typeof video === 'string' && video.length <= 2048 ? video : '';
  const invalidQuery = video !== undefined && (typeof video !== 'string' || video.length > 2048);

  return (
    <AuthFrame title="Create a room" description="Start a room with a video already in its queue."
      footer={<Link href="/rooms">Back to rooms</Link>}>
      <CreateRoomFromVideo initialVideo={initialVideo} invalidQuery={invalidQuery} />
    </AuthFrame>
  );
}
