'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type InstallState = 'checking' | 'available' | 'manual' | 'installed';
type InstallContextValue = { state: InstallState; install(): Promise<void> };
const InstallContext = createContext<InstallContextValue | null>(null);

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<InstallState>('checking');
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      setState('manual');
      return;
    }
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const updateDisplay = () => {
      if (isStandalone()) {
        setPrompt(null);
        setState('installed');
      } else setState((current) => current === 'installed' ? 'manual' : current);
    };
    const onPrompt = (event: Event) => {
      event.preventDefault();
      if (isStandalone()) return;
      setPrompt(event as InstallPromptEvent);
      setState('available');
    };
    const onInstalled = () => {
      setPrompt(null);
      setState('installed');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    displayMode.addEventListener('change', updateDisplay);
    setState(isStandalone() ? 'installed' : 'manual');
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      displayMode.removeEventListener('change', updateDisplay);
    };
  }, []);

  const install = useCallback(async () => {
    if (!prompt) return;
    setPrompt(null);
    setState('manual');
    try {
      await prompt.prompt();
      await prompt.userChoice;
      // The appinstalled event confirms installation where supported.
    } catch {
      // Browsers can reject a prompt that is no longer eligible.
    }
  }, [prompt]);

  return <InstallContext.Provider value={{ state, install }}>{children}</InstallContext.Provider>;
}

export function usePwaInstall() {
  const context = useContext(InstallContext);
  if (!context) throw new Error('PWA install controls require the install provider.');
  return context;
}
