import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { MediaLibraryPanel } from './media-library-panel';

export const metadata: Metadata = { title: 'Media library — Watch' };

export default function MediaLibraryPage() {
  return (
    <AuthFrame
      presence
      eyebrow="Your private video storage"
      title="A library for the videos you choose."
      description="Store original video files privately and resume a transfer if your connection drops."
    >
      <MediaLibraryPanel />
    </AuthFrame>
  );
}
