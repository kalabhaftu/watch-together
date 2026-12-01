import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { DiscoveryCredits } from './discovery-credits';
import { DiscoveryExperience } from './discovery-experience';

export const metadata: Metadata = { title: 'Discover — Watch' };

export default function DiscoverPage() {
  return (
    <AuthFrame
      eyebrow="Browse together"
      title="Find a story."
      description="Explore movie and TV metadata, then save catalog links for your next movie night. The catalog does not provide playable video."
      footer={<DiscoveryCredits />}
    >
      <DiscoveryExperience />
    </AuthFrame>
  );
}
