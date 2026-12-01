import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { WatchHistoryPanel } from './watch-history-panel';

export const metadata: Metadata = { title: 'Watch history — Watch' };

export default function WatchHistoryPage() {
  return (
    <AuthFrame
      presence
      eyebrow="Your playback history"
      title="Your recent media, all in one place."
      description="Review the media you chose to load on this device, then open a source again whenever you want."
    >
      <WatchHistoryPanel />
    </AuthFrame>
  );
}
