import { useCallback, useEffect, useRef, useState } from 'react';
import { getDesktopDiscoveryPrivacy, updateDesktopDiscoveryPrivacy } from './desktop-discovery-privacy-client';

type Options = {
  userId: string | undefined;
  apiOrigin: string;
  readableError(error: unknown): string;
};

export function useDesktopDiscoveryPrivacy({ userId, apiOrigin, readableError }: Options) {
  const [findableByUsername, setFindable] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const savingRef = useRef(false);

  useEffect(() => {
    const current = ++generation.current;
    savingRef.current = false;
    setFindable(null);
    setSaving(false);
    setError('');
    setLoading(Boolean(userId));
    if (userId) {
      void getDesktopDiscoveryPrivacy()
        .then((value) => {
          if (generation.current === current) setFindable(value.findableByUsername);
        })
        .catch((cause: unknown) => {
          if (generation.current === current) setError(readableError(cause));
        })
        .finally(() => {
          if (generation.current === current) setLoading(false);
        });
    }
    return () => { generation.current += 1; };
  }, [userId, apiOrigin, readableError, revision]);

  const update = useCallback(async (value: boolean) => {
    if (!userId || loading || savingRef.current || findableByUsername === null) return;
    const current = generation.current;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await updateDesktopDiscoveryPrivacy(value);
      if (generation.current === current) setFindable(result.findableByUsername);
    } catch (cause) {
      if (generation.current === current) setError(readableError(cause));
    } finally {
      if (generation.current === current) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }, [userId, loading, findableByUsername, readableError]);

  return {
    findableByUsername, loading, saving, error, update,
    reload: () => setRevision((value) => value + 1),
  };
}

export type DesktopDiscoveryPrivacy = ReturnType<typeof useDesktopDiscoveryPrivacy>;
