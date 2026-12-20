import type { Metadata } from 'next';

import { AuthFrame } from '../auth-frame';
import { PasswordResetFlow } from './password-reset-flow';

export const metadata: Metadata = { title: 'Reset password — Watch' };

export default function ResetPasswordPage() {
  return (
    <AuthFrame compact title="Reset password">
      <PasswordResetFlow />
    </AuthFrame>
  );
}
