import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { ScreeningRoomPicker } from './screening-room-picker';

export const metadata: Metadata = { title: 'Screenings — Watch' };

export default function ScreeningsPage() {
  return (
    <AuthFrame title="Screenings">
      <ScreeningRoomPicker />
    </AuthFrame>
  );
}
