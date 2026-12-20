import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { WatchHistoryPanel } from './watch-history-panel';

export const metadata: Metadata = { title: 'Watch history — Watch' };

export default function WatchHistoryPage() {
  return (
    <AuthFrame presence title="History">
      <WatchHistoryPanel />
    </AuthFrame>
  );
}
