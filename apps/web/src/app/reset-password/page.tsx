import type { Metadata } from 'next';

import { PublicEntry } from '../ui/public-entry';
import { PasswordResetFlow } from './password-reset-flow';

export const metadata: Metadata = { title: 'Reset password — Watch', referrer: 'no-referrer' };

export default function ResetPasswordPage() {
  return (
    <PublicEntry title="Reset password">
      <PasswordResetFlow />
    </PublicEntry>
  );
}
