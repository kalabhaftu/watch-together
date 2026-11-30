import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in — Watch' };

export default function LoginPage() {
  return (
    <AuthFrame
      eyebrow="Welcome back"
      title="Sign in."
      description="Your account will be ready for profiles and shared rooms as those features come online."
      footer={<>New to Watch? <Link href="/register">Create a free account</Link></>}
    >
      <LoginForm />
    </AuthFrame>
  );
}
