import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Create account — Watch' };

export default function RegisterPage() {
  return (
    <AuthFrame
      eyebrow="Your movie night starts here"
      title="Create your account."
      description="Set up a free account to keep your profile and future watch rooms together."
      footer={<>Already have an account? <Link href="/login">Sign in</Link></>}
    >
      <RegisterForm />
    </AuthFrame>
  );
}
