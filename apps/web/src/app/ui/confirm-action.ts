export type ConfirmationRequest = {
  message: string;
  confirmLabel: string;
  resolve(value: boolean): void;
};

export const CONFIRMATION_EVENT = 'watch:confirm-action';

export function confirmAction(message: string, confirmLabel = 'Confirm'): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  return new Promise(resolve => {
    const event = new CustomEvent<ConfirmationRequest>(CONFIRMATION_EVENT, {
      cancelable: true, detail: { message, confirmLabel, resolve },
    });
    if (window.dispatchEvent(event)) resolve(false);
  });
}
