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
    <AuthFrame presence title="Messages" fullHeight>
      <MessagesPanel initialUserId={initialUserId} />
    </AuthFrame>
  );
}
