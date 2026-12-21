import type { Metadata } from 'next';
import Link from 'next/link';

import { PublicEntry } from '../ui/public-entry';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in — Watch' };

export default function LoginPage() {
  return (
    <PublicEntry
      title="Sign in"
      footer={<>New to Watch? <Link href="/register">Create account</Link></>}
    >
      <LoginForm />
    </PublicEntry>
  );
}
