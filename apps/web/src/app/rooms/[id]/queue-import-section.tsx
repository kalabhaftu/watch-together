import type { ReactNode } from 'react';

export function QueueImportSection({ label, children }: { label: string; children: ReactNode }) {
  return <section className="media-queue-add" aria-label={label}>{children}</section>;
}
