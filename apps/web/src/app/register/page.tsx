import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Create account — Watch' };

export default function RegisterPage() {
  return (
    <AuthFrame
      compact
      title="Create account"
      footer={
        <>
          Already have an account? <Link href="/login">Sign in</Link>
        </>
      }
    >
      <RegisterForm />
    </AuthFrame>
  );
}
