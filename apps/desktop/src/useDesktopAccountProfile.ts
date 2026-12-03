import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { DesktopAction, DesktopUser } from './desktop-contracts';

type DesktopAccountProfileOptions = {
  user: DesktopUser | null;
  setUser: Dispatch<SetStateAction<DesktopUser | null>>;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
};

export function useDesktopAccountProfile({
  user,
  setUser,
  setAction,
  setError,
  setNotice,
  readableError,
}: DesktopAccountProfileOptions) {
  const [runtime, setRuntime] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    if (!user) return;
    setUsername(user.profile.username);
    setDisplayName(user.profile.displayName);
    void invoke<string>('desktop_runtime_info').then(setRuntime).catch(() => setRuntime(''));
  }, [user]);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAction('save-profile');
    setError('');
    setNotice('');
    try {
      const result = await invoke<{ user: DesktopUser }>('desktop_update_profile', {
        username: username.trim(),
        displayName: displayName.trim(),
      });
      setUser(result.user);
      setNotice('Profile updated.');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  };

  return { runtime, username, displayName, setUsername, setDisplayName, saveProfile };
}
