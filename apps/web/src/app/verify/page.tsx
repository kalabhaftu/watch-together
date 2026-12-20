import type { Metadata } from 'next';

import { AuthFrame } from '../auth-frame';
import { VerifyFlow } from './verify-flow';

export const metadata: Metadata = { title: 'Verify email — Watch', referrer: 'no-referrer' };

export default function VerifyPage() {
  return (
    <AuthFrame compact title="Verify your email">
      <VerifyFlow />
    </AuthFrame>
  );
}
