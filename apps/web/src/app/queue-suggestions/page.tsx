import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { QueueSuggestionRoomPicker } from './queue-suggestion-room-picker';

export const metadata: Metadata = { title: 'Queue suggestions — Watch' };

export default function QueueSuggestionsPage() {
  return (
    <AuthFrame title="Queue suggestions">
      <QueueSuggestionRoomPicker />
    </AuthFrame>
  );
}
