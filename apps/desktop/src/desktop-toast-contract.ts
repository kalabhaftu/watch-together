export type DesktopToastKind = 'success' | 'info' | 'error';

export type DesktopToastInput = {
  kind: DesktopToastKind;
  title: string;
  description?: string;
  durationMs?: number | null;
};

export type DesktopToastNotice = Omit<DesktopToastInput, 'durationMs'> & { id: number };
export type ShowDesktopToast = (input: DesktopToastInput) => void;
