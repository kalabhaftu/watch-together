import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { FriendsPanel } from './friends-panel';

export const metadata: Metadata = { title: 'Friends — Watch' };

export default function FriendsPage() {
  return (
    <AuthFrame
      presence
      eyebrow="Your circle"
      title="Friends."
      description="Find people by username, respond to requests, and see when friends are online."
    >
      <FriendsPanel />
    </AuthFrame>
  );
}
