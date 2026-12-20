import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { DiscoveryCredits } from './discovery-credits';
import { DiscoveryExperience } from './discovery-experience';

export const metadata: Metadata = { title: 'Discover — Watch' };

export default function DiscoverPage() {
  return (
    <AuthFrame title="Discover" footer={<DiscoveryCredits />}>
      <DiscoveryExperience />
    </AuthFrame>
  );
}
