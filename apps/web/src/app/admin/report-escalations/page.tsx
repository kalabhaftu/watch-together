import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { ReportEscalationsPanel } from './report-escalations-panel';

export const metadata: Metadata = {
  title: 'Platform report escalations — Watch',
  robots: { index: false, follow: false },
};

export default function ReportEscalationsPage() {
  return (
    <AdminFrame title="Platform report escalations" description="Restricted review of reports escalated by room owners.">
      <ReportEscalationsPanel />
    </AdminFrame>
  );
}
