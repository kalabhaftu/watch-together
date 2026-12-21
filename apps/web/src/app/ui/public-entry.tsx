import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './public-entry.module.css';

export function PublicEntry({
  title,
  description,
  footer,
  children,
}: {
  title: string;
  description?: string;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={styles.page}>
      <main className={styles.entry + ' is-compact'} aria-labelledby="entry-title">
        <Link className={styles.brand} href="/" aria-label="Watch home">
          <img src="/mark.svg" width="32" height="32" alt="" />
          watch
        </Link>
        <h1 id="entry-title">{title}</h1>
        {description && <p className={styles.description}>{description}</p>}
        {children}
        {footer && <p className={styles.switcher}>{footer}</p>}
      </main>
      <footer className={styles.footer}>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}
