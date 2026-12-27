import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { AdminHttpMetricsPanel } from './admin-http-metrics-panel';

export const metadata: Metadata = {
  title: 'HTTP metrics — Watch',
  robots: { index: false, follow: false },
};

export default function AdminHttpMetricsPage() {
  return <AdminFrame title="HTTP metrics" description="Restricted request and latency diagnostics.">
    <AdminHttpMetricsPanel />
  </AdminFrame>;
}
