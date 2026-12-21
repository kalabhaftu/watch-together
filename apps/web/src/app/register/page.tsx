import type { Metadata } from 'next';
import Link from 'next/link';

import { PublicEntry } from '../ui/public-entry';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Create account — Watch' };

export default function RegisterPage() {
  return (
    <PublicEntry
      title="Create account"
      footer={<>Already have an account? <Link href="/login">Sign in</Link></>}
    >
      <RegisterForm />
    </PublicEntry>
  );
}
