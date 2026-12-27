'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './confirmation-dialog.module.css';
import { CONFIRMATION_EVENT, type ConfirmationRequest } from './confirm-action';

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const queue = useRef<ConfirmationRequest[]>([]);
  const [current, setCurrent] = useState<ConfirmationRequest | null>(null);

  useEffect(() => {
    const receive = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const request = event.detail as ConfirmationRequest;
      event.preventDefault();
      if (queue.current.some(item => item.message === request.message)) {
        request.resolve(false);
        return;
      }
      queue.current.push(request);
      if (queue.current.length === 1) setCurrent(request);
    };
    window.addEventListener(CONFIRMATION_EVENT, receive);
    return () => {
      window.removeEventListener(CONFIRMATION_EVENT, receive);
      for (const request of queue.current.splice(0)) request.resolve(false);
    };
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (current) {
      if (!element.open) element.showModal();
      cancel.current?.focus();
    } else if (element.open) element.close();
  }, [current]);

  function finish(confirmed: boolean) {
    const request = queue.current.shift();
    request?.resolve(confirmed);
    setCurrent(queue.current[0] ?? null);
  }

  return <>
    {children}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="confirmation-title"
      aria-describedby="confirmation-message" onCancel={event => { event.preventDefault(); finish(false); }}>
      <h2 id="confirmation-title">Confirm action</h2>
      <p id="confirmation-message">{current?.message}</p>
      <div className={styles.actions}>
        <button ref={cancel} type="button" className="button-secondary" onClick={() => finish(false)}>Cancel</button>
        <button type="button" className="button-primary" onClick={() => finish(true)}>{current?.confirmLabel ?? 'Confirm'}</button>
      </div>
    </dialog>
  </>;
}
