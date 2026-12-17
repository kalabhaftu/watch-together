import Link from 'next/link';
import type { ReactNode } from 'react';

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <Link href="/" className="legal-brand">Watch</Link>
        <span>Last updated December 17, 2026</span>
      </header>
      <article>
        <p className="eyebrow">Watch service information</p>
        <h1>{title}</h1>
        {children}
        <p className="legal-back-link"><Link href="/">Back to Watch</Link></p>
      </article>
    </main>
  );
}
