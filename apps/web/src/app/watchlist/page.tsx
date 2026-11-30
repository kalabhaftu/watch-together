import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { PersonalWatchlistPanel } from '../personal-watchlist-panel';

export const metadata: Metadata = { title: 'Your watchlist — Watch' };

export default function WatchlistPage() {
  return (
    <AuthFrame
      presence
      eyebrow="Your collection"
      title="Keep a list for later."
      description="Save media links in your personal list. Your sources stay private and open only when you choose one."
    >
      <PersonalWatchlistPanel />
    </AuthFrame>
  );
}
