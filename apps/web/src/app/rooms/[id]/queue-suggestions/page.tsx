import type { Metadata } from 'next';
import { AuthFrame } from '../../../auth-frame';
import { RoomQueueSuggestions } from './room-queue-suggestions';

export const metadata: Metadata = { title: 'Room queue suggestions — Watch' };

export default async function RoomQueueSuggestionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthFrame presence roomId={id} title="Queue suggestions">
      <RoomQueueSuggestions key={id} roomId={id} />
    </AuthFrame>
  );
}
