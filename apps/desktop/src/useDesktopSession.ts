import { useCallback, useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { ApiStatus, AuthMode, DesktopAction, DesktopMainView, DesktopUser } from './desktop-contracts';

type RegistrationResult = { message: string; verificationUrl?: string };

type DesktopSessionOptions = {
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setMainView: Dispatch<SetStateAction<DesktopMainView>>;
  readableError(error: unknown): string;
};

const DEVELOPMENT_API_ORIGIN = import.meta.env.DEV
  ? (import.meta.env.VITE_API_URL?.trim() || 'http://127.0.0.1:3001')
  : '';

export function useDesktopSession({
  setAction,
  setError,
  setNotice,
  setMainView,
  readableError,
}: DesktopSessionOptions) {
  const [user, setUser] = useState<DesktopUser | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [apiOrigin, setApiOrigin] = useState(DEVELOPMENT_API_ORIGIN);
  const [apiOriginDraft, setApiOriginDraft] = useState(DEVELOPMENT_API_ORIGIN);
  const [apiStatus, setApiStatus] = useState<ApiStatus>(DEVELOPMENT_API_ORIGIN ? 'checking' : 'unconfigured');
  const [apiMessage, setApiMessage] = useState('');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [verificationUrl, setVerificationUrl] = useState('');
  const bootstrapStarted = useRef(false);

  const connectToApi = useCallback(async (value: string) => {
    const trimmed = value.trim().replace(/\/$/, '');
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('Enter a valid API origin, such as https://api.example.com.');
    }
    const isLocalDevelopment = import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    if (
      parsed.origin !== trimmed ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !['http:', 'https:'].includes(parsed.protocol) ||
      (parsed.protocol !== 'https:' && !isLocalDevelopment)
    ) {
      throw new Error(import.meta.env.DEV
        ? 'Use an API origin without a path. HTTP is allowed only for a local development server.'
        : 'Use an HTTPS API origin without a path.');
    }

    setApiStatus('checking');
    setApiMessage('Checking the shared API…');
    setSessionError('');
    const normalized = parsed.origin;
    if (user && normalized !== apiOrigin) {
      try { await invoke('desktop_logout'); } catch { /* The next API origin still needs to be usable. */ }
      setUser(null);
    }
    await invoke<{ baseUrl: string }>('desktop_set_api_url', { baseUrl: normalized });
    setApiOrigin(normalized);
    setApiOriginDraft(normalized);
    const health = await invoke<{ live: boolean; ready: boolean }>('desktop_check_api');
    if (!health.live) throw new Error('The API is not responding. Check the address and try again.');
    if (!health.ready) throw new Error('The API is running but is not ready yet. Check the database connection and try again.');
    setApiStatus('ready');
    setApiMessage('API is ready.');
    const account = await invoke<{ user: DesktopUser | null }>('desktop_me');
    setUser(account.user);
    if (account.user) setAuthEmail(account.user.email);
    return account.user;
  }, [apiOrigin, user]);

  useEffect(() => {
    if (bootstrapStarted.current) return;
    bootstrapStarted.current = true;
    const bootstrap = async () => {
      setSessionLoading(true);
      if (!apiOrigin) {
        setApiStatus('unconfigured');
        setApiMessage('Set the API origin to continue.');
        setSessionLoading(false);
        return;
      }
      try {
        await connectToApi(apiOrigin);
      } catch (cause) {
        setUser(null);
        setApiStatus('unavailable');
        setApiMessage(readableError(cause));
        setSessionError(readableError(cause));
      } finally {
        setSessionLoading(false);
      }
    };
    void bootstrap();
    // The API is selected once when this process starts; changing it goes through the settings form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyApiOrigin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAction('configure-api');
    setError('');
    setNotice('');
    try {
      const account = await connectToApi(apiOriginDraft);
      setNotice(account ? `Connected to ${apiOriginDraft.trim().replace(/\/$/, '')}.` : 'API is ready. Sign in to continue.');
    } catch (cause) {
      setApiStatus('unavailable');
      setApiMessage(readableError(cause));
      setSessionError(readableError(cause));
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setAuthMessage('');
    setVerificationUrl('');
    if (authMode === 'register') {
      setAction('register');
      try {
        const result = await invoke<RegistrationResult>('desktop_register', {
          email: authEmail.trim(),
          password: authPassword,
          username: authUsername.trim(),
          displayName: authDisplayName.trim(),
        });
        setAuthMessage(result.message);
        setVerificationUrl(result.verificationUrl ?? '');
        setAuthPassword('');
      } catch (cause) {
        setError(readableError(cause));
      } finally {
        setAction(null);
      }
      return;
    }

    setAction('login');
    try {
      const result = await invoke<{ user: DesktopUser }>('desktop_login', {
        email: authEmail.trim(),
        password: authPassword,
      });
      setUser(result.user);
      setAuthPassword('');
      setSessionError('');
      setAuthMessage('');
      setMainView('home');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const signOut = async () => {
    setAction('logout');
    setError('');
    setNotice('');
    try {
      await invoke('desktop_logout');
      setUser(null);
      setNotice('You have signed out.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  const retryApiConnection = () => {
    void connectToApi(apiOriginDraft).catch((cause: unknown) => setSessionError(readableError(cause)));
  };

  const toggleAuthMode = () => {
    setAuthMode((current) => current === 'login' ? 'register' : 'login');
    setError('');
    setAuthMessage('');
    setVerificationUrl('');
  };

  return {
    user,
    setUser,
    sessionLoading,
    sessionError,
    apiOrigin,
    apiOriginDraft,
    setApiOriginDraft,
    apiStatus,
    apiMessage,
    authMode,
    authEmail,
    setAuthEmail,
    authPassword,
    setAuthPassword,
    authUsername,
    setAuthUsername,
    authDisplayName,
    setAuthDisplayName,
    authMessage,
    verificationUrl,
    applyApiOrigin,
    submitAuth,
    signOut,
    retryApiConnection,
    showLoginMode: () => setAuthMode('login'),
    toggleAuthMode,
  };
}
