import { useEffect, useRef, useState } from 'react';
import { DesktopProfilePhotoError, getDesktopProfilePhoto, removeDesktopProfilePhoto, saveDesktopProfilePhoto } from './desktop-profile-photo-client';
import { normalizeDesktopProfilePhoto } from './desktop-profile-photo-normalize';

type PhotoSelection = { accountId: string; image: Blob; previewUrl: string };
type SavedPhoto = { accountId: string; bytes: Uint8Array | null };

type DesktopProfilePhotoOptions = {
  accountId: string;
  onSessionExpired(): void;
};

function photoObjectUrl(bytes: Uint8Array): string {
  const safeBytes = Uint8Array.from(bytes);
  return URL.createObjectURL(new Blob([safeBytes.buffer as ArrayBuffer], { type: 'image/png' }));
}

export function useDesktopProfilePhoto({ accountId, onSessionExpired }: DesktopProfilePhotoOptions) {
  const [savedPhoto, setSavedPhoto] = useState<SavedPhoto>({ accountId, bytes: null });
  const [savedPhotoUrl, setSavedPhotoUrl] = useState('');
  const [loadedAccountId, setLoadedAccountId] = useState(accountId);
  const [selection, setSelection] = useState<PhotoSelection | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState('');
  const selectionAttempt = useRef(0);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;

  useEffect(() => {
    let cancelled = false;
    setSavedPhoto({ accountId, bytes: null });
    setSelection(null);
    setLoadedAccountId('');
    setLoading(true);
    setMessage('');

    void getDesktopProfilePhoto(accountId)
      .then((photo) => {
        if (!cancelled) setSavedPhoto({ accountId, bytes: photo });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof DesktopProfilePhotoError && error.status === 401) {
          onSessionExpiredRef.current();
          return;
        }
        setMessage(error instanceof Error ? error.message : 'The profile photo could not be loaded.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedAccountId(accountId);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      selectionAttempt.current += 1;
    };
  }, [accountId]);

  useEffect(() => {
    if (!savedPhoto.bytes) {
      setSavedPhotoUrl('');
      return;
    }
    const url = photoObjectUrl(savedPhoto.bytes);
    setSavedPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [savedPhoto]);

  useEffect(() => {
    return () => {
      if (selection) URL.revokeObjectURL(selection.previewUrl);
    };
  }, [selection]);

  async function choose(file: File): Promise<void> {
    if (busy || preparing) return;
    const attempt = ++selectionAttempt.current;
    setPreparing(true);
    setMessage('');
    setSelection(null);
    try {
      const image = await normalizeDesktopProfilePhoto(file);
      if (attempt !== selectionAttempt.current) return;
      setSelection({ accountId, image, previewUrl: URL.createObjectURL(image) });
      setMessage('Preview ready. Save it when it looks right.');
    } catch (error) {
      if (attempt === selectionAttempt.current) {
        setMessage(error instanceof Error ? error.message : 'That image could not be prepared. Choose another image.');
      }
    } finally {
      if (attempt === selectionAttempt.current) setPreparing(false);
    }
  }

  function discard(): void {
    selectionAttempt.current += 1;
    setSelection(null);
    setPreparing(false);
    setMessage('Preview discarded.');
  }

  async function save(): Promise<void> {
    if (!selection || selection.accountId !== accountId || busy || preparing) return;
    setBusy(true);
    setMessage('');
    try {
      setSavedPhoto({ accountId, bytes: await saveDesktopProfilePhoto(accountId, selection.image) });
      setSelection(null);
      setMessage('Profile photo saved.');
    } catch (error) {
      if (error instanceof DesktopProfilePhotoError && error.status === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setMessage(error instanceof Error ? error.message : 'The profile photo could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    if (busy || preparing) return;
    setBusy(true);
    setMessage('');
    try {
      await removeDesktopProfilePhoto(accountId);
      setSavedPhoto({ accountId, bytes: null });
      setSelection(null);
      setMessage('Profile photo removed.');
    } catch (error) {
      if (error instanceof DesktopProfilePhotoError && error.status === 401) {
        onSessionExpiredRef.current();
        return;
      }
      setMessage(error instanceof Error ? error.message : 'The profile photo could not be removed.');
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    preparing,
    message,
    loading: loading || loadedAccountId !== accountId,
    hasPhoto: savedPhoto.accountId === accountId && savedPhoto.bytes !== null,
    previewUrl: selection?.accountId === accountId ? selection.previewUrl : savedPhoto.accountId === accountId ? savedPhotoUrl : '',
    hasSelection: selection?.accountId === accountId,
    choose,
    discard,
    save,
    remove,
  };
}
