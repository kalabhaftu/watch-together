import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { JoinInviteFlow } from './join-invite-flow';

export const metadata: Metadata = { title: 'Join a room — Watch', referrer: 'no-referrer' };

export default function JoinPage() {
  return (
    <AuthFrame
      eyebrow="Room invitation"
      title="Join a room."
      description="Invitation links are private and can expire or reach their use limit."
      footer={<>Need an account? <Link href="/register">Create a free account</Link></>}
    >
      <JoinInviteFlow />
    </AuthFrame>
  );
}
