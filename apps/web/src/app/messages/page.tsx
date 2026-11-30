import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { MessagesPanel } from './messages-panel';

export const metadata: Metadata = { title: 'Messages — Watch' };

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ userId?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialUserId = typeof params.userId === 'string' ? params.userId : null;
  return (
    <AuthFrame
      presence
      eyebrow="Private conversations"
      title="Messages."
      description="Keep up with your friends through private, plain-text conversations."
    >
      <MessagesPanel initialUserId={initialUserId} />
    </AuthFrame>
  );
}
