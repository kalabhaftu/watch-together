import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { AdminFeatureFlagsPanel } from './admin-feature-flags-panel';

export const metadata: Metadata = {
  title: 'Feature flags — Watch',
  robots: { index: false, follow: false },
};

export default function AdminFeatureFlagsPage() {
  return (
    <AdminFrame title="Feature flags" description="Manage platform-wide feature availability.">
      <AdminFeatureFlagsPanel />
    </AdminFrame>
  );
}
