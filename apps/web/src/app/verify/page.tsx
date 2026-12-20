import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { VerifyFlow } from './verify-flow';

export const metadata: Metadata = { title: 'Verify email — Watch', referrer: 'no-referrer' };

export default function VerifyPage() {
  return (
    <AuthFrame
      compact
      title="Verify your email"
      description="Confirm the address used to create your account. Verification links expire and can only be used once."
      footer={
        <>
          Need another link? <Link href="/login">Return to sign in</Link>
        </>
      }
    >
      <VerifyFlow />
    </AuthFrame>
  );
}
