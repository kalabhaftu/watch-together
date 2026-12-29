import type { ReactNode } from 'react';
import Link from 'next/link';
import { WebAppShell } from '../web-app-shell';
import { AdminNavigation } from './admin-navigation';
import styles from './admin-frame.module.css';

export function AdminFrame({ title, description, children }: {
  title: string; description: string; children: ReactNode;
}) {
  return <WebAppShell>
    <main className={styles.workspace}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}><strong>Administration</strong><Link href="/home">Back to app</Link></div>
        <AdminNavigation />
      </aside>
      <div className={styles.content}>
        <header className={styles.header}><p>Administration</p><h1>{title}</h1><div>{description}</div></header>
        <div className={styles.body}>{children}</div>
      </div>
    </main>
  </WebAppShell>;
}
