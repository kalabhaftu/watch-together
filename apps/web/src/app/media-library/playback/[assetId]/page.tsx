import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthFrame } from '../../../auth-frame';
import { MediaLibraryPlayer } from '../../media-library-player';
import { readMediaLibraryPlaybackResumePosition } from '../../media-library-playback-route';

export const metadata: Metadata = { title: 'Private video playback — Watch' };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MediaLibraryPlaybackPage({ params, searchParams }: {
  params: Promise<{ assetId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ assetId }, query] = await Promise.all([params, searchParams]);
  if (!UUID_PATTERN.test(assetId)) notFound();
  const initialPositionMs = Object.keys(query).length === 1
    ? readMediaLibraryPlaybackResumePosition(query.positionMs)
    : null;

  return (
    <AuthFrame
      presence
      eyebrow="Private to your account"
      title="Play a video from your library."
      description="Stream the original upload with browser playback controls."
    >
      <MediaLibraryPlayer assetId={assetId.toLowerCase()} initialPositionMs={initialPositionMs} />
    </AuthFrame>
  );
}
