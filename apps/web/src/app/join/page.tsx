import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicEntry } from '../ui/public-entry';
import { JoinInviteFlow } from './join-invite-flow';

export const metadata: Metadata = { title: 'Join a room — Watch', referrer: 'no-referrer' };

export default function JoinPage() {
  return (
    <PublicEntry
      title="Join room"
      footer={
        <>
          Need an account? <Link href="/register">Create account</Link>
        </>
      }
    >
      <JoinInviteFlow />
    </PublicEntry>
  );
}
