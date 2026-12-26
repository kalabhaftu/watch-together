import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { CreateRoomFromVideo } from './create-room-from-video';

export const metadata: Metadata = { title: 'Create a room — Watch' };

export default async function CreatePage({ searchParams }: {
  searchParams: Promise<{ video?: string | string[]; schedule?: string | string[] }>;
}) {
  const { video, schedule } = await searchParams;
  const initialVideo = typeof video === 'string' && video.length <= 2048 ? video : '';
  const invalidQuery = video !== undefined && (typeof video !== 'string' || video.length > 2048);

  return (
    <AuthFrame title="Create a room" description="Add a video or schedule a screening for later."
      footer={<Link href="/rooms">Back to rooms</Link>}>
      <CreateRoomFromVideo initialVideo={initialVideo} invalidQuery={invalidQuery} scheduleInitially={schedule === '1'} />
    </AuthFrame>
  );
}
