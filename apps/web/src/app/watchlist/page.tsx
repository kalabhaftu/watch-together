import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { PersonalWatchlistPanel } from '../personal-watchlist-panel';

export const metadata: Metadata = { title: 'Your watchlist — Watch' };

export default function WatchlistPage() {
  return (
    <AuthFrame presence title="Watchlist">
      <PersonalWatchlistPanel />
    </AuthFrame>
  );
}
