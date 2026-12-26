import type { Metadata } from 'next';
import { PublicEntry } from '../ui/public-entry';
import { EmailChangeConfirmation } from './email-change-confirmation';

export const metadata: Metadata = { title: 'Confirm email change — Watch', referrer: 'no-referrer' };

export default function ChangeEmailPage() {
  return <PublicEntry title="Confirm email change"><EmailChangeConfirmation /></PublicEntry>;
}
