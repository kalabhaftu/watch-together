import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { DesktopToastNotice } from './desktop-toast-contract';
import './styles/toasts.css';

export function DesktopToastViewport({ items, onDismiss }: { items: DesktopToastNotice[]; onDismiss(id: number): void }) {
  return <div className="desktop-toast-viewport" role="region" aria-label="Notifications">
    {items.map((item) => <article key={item.id} className={`desktop-toast is-${item.kind}`}
      role={item.kind === 'error' ? 'alert' : 'status'} aria-live={item.kind === 'error' ? 'assertive' : 'polite'} aria-atomic="true">
      <div className="desktop-toast-copy"><strong>{item.title}</strong>{item.description && <p>{item.description}</p>}</div>
      <button className="desktop-toast-dismiss" type="button" onClick={() => onDismiss(item.id)} aria-label={`Dismiss notification: ${item.title}`}>
        <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
      </button>
    </article>)}
  </div>;
}
