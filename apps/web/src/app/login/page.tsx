import type { Metadata } from 'next';

import { AuthEntry } from './auth-entry';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in — Watch' };

export default function LoginPage() {
  return (
    <AuthEntry mode="login">
      <LoginForm />
    </AuthEntry>
  );
}
