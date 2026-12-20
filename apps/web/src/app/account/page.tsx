import type { Metadata } from 'next';
import { AuthFrame } from '../auth-frame';
import { AccountPanel } from './account-panel';

export const metadata: Metadata = { title: 'Your account — Watch' };

export default function AccountPage() {
  return (
    <AuthFrame presence title="Settings">
      <AccountPanel />
    </AuthFrame>
  );
}
