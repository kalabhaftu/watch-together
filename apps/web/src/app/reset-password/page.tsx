import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { PasswordResetFlow } from './password-reset-flow';

export const metadata: Metadata = { title: 'Reset password — Watch' };

export default function ResetPasswordPage() {
  return (
    <AuthFrame
      compact
      title="Reset password"
      description="Use a one-time email link to restore access to your account."
      footer={
        <>
          Remembered it? <Link href="/login">Sign in</Link>
        </>
      }
    >
      <PasswordResetFlow />
    </AuthFrame>
  );
}
