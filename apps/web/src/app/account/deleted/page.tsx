import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../../auth-frame';

export const metadata: Metadata = { title: 'Account deleted — Watch' };

export default async function AccountDeletedPage({
  searchParams,
}: {
  searchParams: Promise<{ localCleanup?: string }>;
}) {
  const { localCleanup } = await searchParams;
  const localCleanupComplete = localCleanup === 'complete';
  return (
    <AuthFrame
      eyebrow="Account deleted"
      title="You’re signed out."
      description="Your profile was anonymized and private account data was removed. Shared conversations and room history remain under a Deleted account identity."
    >
      <div className="auth-result">
        <h2>Account deletion complete</h2>
        <p>Your room memberships and sign-in sessions have ended.</p>
        <p>
          {localCleanupComplete
            ? 'Unsent messages stored on this browser were cleared. Offline drafts on your other devices may remain there and cannot send after deletion.'
            : 'The account is deleted, but this browser could not clear its offline message drafts. Clear this site’s browser data to remove them. Drafts on your other devices may remain there and cannot send after deletion.'}
        </p>
        <Link className="button-primary auth-action-link" href="/">Go to home</Link>
      </div>
    </AuthFrame>
  );
}
