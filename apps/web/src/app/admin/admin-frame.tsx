import type { ReactNode } from 'react';
import { AuthFrame } from '../auth-frame';
import styles from './admin-frame.module.css';

export function AdminFrame({ title, description, children }: {
  title: string; description: string; children: ReactNode;
}) {
  return <div className={styles.workspace}>
    <AuthFrame title={title} description={description}>{children}</AuthFrame>
  </div>;
}
