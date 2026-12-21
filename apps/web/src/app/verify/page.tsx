import type { Metadata } from 'next';

import { PublicEntry } from '../ui/public-entry';
import { VerifyFlow } from './verify-flow';

export const metadata: Metadata = { title: 'Verify email — Watch', referrer: 'no-referrer' };

export default function VerifyPage() {
  return (
    <PublicEntry title="Verify your email">
      <VerifyFlow />
    </PublicEntry>
  );
}
