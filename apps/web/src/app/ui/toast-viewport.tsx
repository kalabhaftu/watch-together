import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
export type ToastKind = 'success' | 'info' | 'error';

export type ToastNotice = {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
};

export function ToastViewport({ items, onDismiss }: { items: ToastNotice[]; onDismiss(id: string): void }) {
  return (
    <div className="watch-toast-viewport" role="region" aria-label="Notifications">
      {items.map((item) => (
        <article
          className={`watch-toast is-${item.kind}`}
          key={item.id}
          role={item.kind === 'error' ? 'alert' : 'status'}
          aria-live={item.kind === 'error' ? 'assertive' : 'polite'}
          aria-atomic="true"
        >
          <div className="watch-toast-copy">
            <strong>{item.title}</strong>
            {item.description ? <p>{item.description}</p> : null}
          </div>
          <button
            className="watch-toast-dismiss"
            type="button"
            onClick={() => onDismiss(item.id)}
            aria-label={`Dismiss notification: ${item.title}`}
          >
            <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
          </button>
        </article>
      ))}
    </div>
  );
}
