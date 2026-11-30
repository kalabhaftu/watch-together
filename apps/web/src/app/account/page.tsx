import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { AccountPanel } from './account-panel';

export const metadata: Metadata = { title: 'Your account — Watch' };

export default function AccountPage() {
  return (
    <AuthFrame
      presence
      eyebrow="Account"
      title="Your profile."
      description="Your account is connected to the shared service. Rooms, messages, and playback are still being built."
    >
      <AccountPanel />
    </AuthFrame>
  );
}
