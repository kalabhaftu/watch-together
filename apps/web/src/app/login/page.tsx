import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in — Watch' };

export default function LoginPage() {
  return (
    <AuthFrame
      compact
      title="Sign in"
      footer={
        <>
          New to Watch? <Link href="/register">Create account</Link>
        </>
      }
    >
      <LoginForm />
    </AuthFrame>
  );
}
