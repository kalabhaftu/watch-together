import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { ConnectionDiagnostics } from './connection-diagnostics';

export const metadata: Metadata = {
  title: 'Connection — Watch',
  description: 'Check your connection to Watch and the network information your browser provides.',
};

export default function ConnectionPage() {
  return (
    <AuthFrame title="Connection" description="Check whether Watch is reachable and view your browser’s network estimate."
      footer={<Link href="/help">Help and FAQ</Link>}>
      <ConnectionDiagnostics />
    </AuthFrame>
  );
}
