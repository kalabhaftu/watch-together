import type { Metadata } from 'next';
import { AdminFrame } from '../admin-frame';
import { AdminAuditPanel } from './admin-audit-panel';

export const metadata: Metadata = { title: 'Administrative audit — Watch', robots: { index: false, follow: false } };

export default function AdminAuditPage() {
  return <AdminFrame title="Administrative audit" description="Review recorded administrative actions.">
    <AdminAuditPanel />
  </AdminFrame>;
}
