import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { RoomDashboard } from './room-dashboard';

export const metadata: Metadata = { title: 'Rooms — Watch' };

export default async function RoomsPage({ searchParams }: { searchParams: Promise<{ create?: string | string[] }> }) {
  const { create } = await searchParams;
  return (
    <AuthFrame presence title="Rooms">
      <RoomDashboard create={create === '1'} />
    </AuthFrame>
  );
}
