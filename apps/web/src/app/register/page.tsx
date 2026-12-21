import type { Metadata } from 'next';

import { AuthEntry } from '../login/auth-entry';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Create account — Watch' };

export default function RegisterPage() {
  return (
    <AuthEntry mode="register">
      <RegisterForm />
    </AuthEntry>
  );
}
