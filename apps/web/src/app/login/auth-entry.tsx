import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './auth-entry.module.css';

export function AuthEntry({ mode, children }: { mode: 'login' | 'register'; children: ReactNode }) {
  const signingIn = mode === 'login';
  return (
    <div className={styles.page}>
      <main className={styles.entry + ' is-compact'} aria-labelledby="entry-title">
        <Link className={styles.brand} href="/" aria-label="Watch home">
          <img src="/mark.svg" width="32" height="32" alt="" />
          watch
        </Link>
        <h1 id="entry-title">{signingIn ? 'Sign in' : 'Create account'}</h1>
        {children}
        <p className={styles.switcher}>
          {signingIn ? 'New to Watch?' : 'Already have an account?'}{' '}
          <Link href={signingIn ? '/register' : '/login'}>{signingIn ? 'Create account' : 'Sign in'}</Link>
        </p>
      </main>
      <footer className={styles.footer}>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}
