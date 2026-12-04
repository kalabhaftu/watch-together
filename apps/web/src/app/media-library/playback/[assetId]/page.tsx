import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthFrame } from '../../../auth-frame';
import { MediaLibraryPlayer } from '../../media-library-player';

export const metadata: Metadata = { title: 'Private video playback — Watch' };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MediaLibraryPlaybackPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  if (!UUID_PATTERN.test(assetId)) notFound();

  return (
    <AuthFrame
      presence
      eyebrow="Private to your account"
      title="Play a video from your library."
      description="Stream the original upload with browser playback controls."
    >
      <MediaLibraryPlayer assetId={assetId.toLowerCase()} />
    </AuthFrame>
  );
}
