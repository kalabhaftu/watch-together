import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { FriendsPanel } from './friends-panel';

export const metadata: Metadata = { title: 'Friends — Watch' };

export default async function FriendsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const showRequests = (await searchParams).section === 'requests';
  return (
    <AuthFrame presence title="Friends">
      <FriendsPanel showRequests={showRequests} />
    </AuthFrame>
  );
}
