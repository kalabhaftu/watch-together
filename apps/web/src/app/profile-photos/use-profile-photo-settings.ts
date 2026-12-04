'use client';

import { useEffect, useRef, useState } from 'react';
import { ProfilePhotoRequestError, removeProfilePhoto, saveProfilePhoto } from './profile-photo-client';
import { normalizeProfilePhoto } from './profile-photo-normalize';

export type ProfilePhotoSelection = { image: Blob; previewUrl: string };

export function useProfilePhotoSettings(userId: string, onSessionExpired: () => void) {
  const [selection, setSelection] = useState<ProfilePhotoSelection | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState('');
  const selectionAttemptRef = useRef(0);

  useEffect(() => {
    return () => {
      if (selection) URL.revokeObjectURL(selection.previewUrl);
    };
  }, [selection]);

  async function choose(file: File): Promise<void> {
    if (busy || preparing) return;
    const attempt = ++selectionAttemptRef.current;
    setPreparing(true);
    setMessage('');
    setSelection(null);
    try {
      const image = await normalizeProfilePhoto(file);
      if (attempt !== selectionAttemptRef.current) return;
      setSelection({ image, previewUrl: URL.createObjectURL(image) });
      setMessage('Preview ready. Save it when it looks right.');
    } catch (error) {
      if (attempt === selectionAttemptRef.current) {
        setMessage(error instanceof Error ? error.message : 'That image could not be prepared. Choose another image.');
      }
    } finally {
      if (attempt === selectionAttemptRef.current) setPreparing(false);
    }
  }

  function discard(): void {
    selectionAttemptRef.current += 1;
    setSelection(null);
    setPreparing(false);
    setMessage('Preview discarded.');
  }

  async function save(): Promise<void> {
    if (!selection || busy || preparing) return;
    setBusy(true);
    setMessage('');
    try {
      await saveProfilePhoto(userId, selection.image);
      setSelection(null);
      setMessage('Profile photo saved.');
    } catch (error) {
      if (error instanceof ProfilePhotoRequestError && error.status === 401) {
        onSessionExpired();
        return;
      }
      setMessage(error instanceof ProfilePhotoRequestError ? error.message : 'Could not save the profile photo. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    if (busy || preparing) return;
    setBusy(true);
    setMessage('');
    try {
      await removeProfilePhoto(userId);
      setSelection(null);
      setMessage('Profile photo removed.');
    } catch (error) {
      if (error instanceof ProfilePhotoRequestError && error.status === 401) {
        onSessionExpired();
        return;
      }
      setMessage(error instanceof ProfilePhotoRequestError ? error.message : 'Could not remove the profile photo. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return { selection, busy, preparing, message, choose, discard, save, remove };
}
