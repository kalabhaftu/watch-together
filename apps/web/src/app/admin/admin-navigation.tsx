'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import styles from './admin-frame.module.css';

const groups = [
  { title: 'Workspace', links: [['/admin', 'Overview'], ['/admin/service-health', 'Service health'], ['/admin/http-metrics', 'HTTP metrics']] },
  { title: 'Management', links: [['/admin/users', 'Users'], ['/admin/rooms', 'Rooms'], ['/admin/report-escalations', 'Reports'], ['/admin/shared-browser-sessions', 'Browser sessions']] },
  { title: 'Configuration', links: [['/admin/feature-flags', 'Feature flags'], ['/admin/storage-limit', 'Storage limit'], ['/admin/audit', 'Audit history']] },
];

const icons: Record<string, string> = {
  '/admin': 'M3 3h8v8H3z M13 3h8v5h-8z M3 13h8v8H3z M13 10h8v11h-8z',
  '/admin/service-health': 'M2 12h5l3-8 4 16 3-8h5',
  '/admin/http-metrics': 'M4 20V9 M10 20V4 M16 20v-8 M22 20H2',
  '/admin/users': 'M16 21v-3a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v3 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a4 4 0 0 1 0 8 M21 21v-3a5 5 0 0 0-3-4',
  '/admin/rooms': 'M3 5h18v14H3z M3 9h18',
  '/admin/report-escalations': 'M5 21V3 M5 4h14l-3 5 3 5H5',
  '/admin/shared-browser-sessions': 'M3 4h18v16H3z M3 8h18',
  '/admin/feature-flags': 'M4 7h16 M4 17h16 M8 4v6 M16 14v6',
  '/admin/storage-limit': 'M4 5h16v6H4z M4 14h16v6H4z',
  '/admin/audit': 'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4',
};

function NavigationIcon({ href }: { href: string }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[href]} />
  </svg>;
}

export function AdminNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  return <nav className={styles.nav} aria-label="Administration">
    <label className={styles.mobileNav}>Admin section
      <select value={pathname} onChange={event => router.push(event.target.value)}>
        {groups.map(group => <optgroup key={group.title} label={group.title}>
          {group.links.map(([href, label]) => <option key={href} value={href}>{label}</option>)}
        </optgroup>)}
      </select>
    </label>
    {groups.map(group => <div className={styles.navGroup} key={group.title}>
      <span className={styles.groupTitle}>{group.title}</span>
      <div className={styles.navLinks}>{group.links.map(([href, label]) => <Link key={href} href={href}
        aria-current={pathname === href ? 'page' : undefined}><NavigationIcon href={href} />{label}</Link>)}</div>
    </div>)}
  </nav>;
}
