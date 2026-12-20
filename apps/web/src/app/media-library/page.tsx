import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { MediaLibraryPanel } from './media-library-panel';

export const metadata: Metadata = { title: 'Media library — Watch' };

export default function MediaLibraryPage() {
  return (
    <AuthFrame presence title="Media library">
      <MediaLibraryPanel />
    </AuthFrame>
  );
}
