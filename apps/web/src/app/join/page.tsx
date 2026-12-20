import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { JoinInviteFlow } from './join-invite-flow';

export const metadata: Metadata = { title: 'Join a room — Watch', referrer: 'no-referrer' };

export default function JoinPage() {
  return (
    <AuthFrame
      compact
      title="Join room"
      footer={
        <>
          Need an account? <Link href="/register">Create account</Link>
        </>
      }
    >
      <JoinInviteFlow />
    </AuthFrame>
  );
}
