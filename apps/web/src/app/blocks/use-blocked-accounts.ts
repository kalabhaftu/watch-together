'use client';

import { useCallback, useEffect, useState } from 'react';
import { BlocksRequestError, blocksRequest, readBlockList, readCreatedBlock, readRemovedBlock, type BlockedUser } from './blocks-client';

type ActionFailure = { ok: false; message: string };
type BlockResult =
  | { ok: true; blockedUser: BlockedUser }
  | ActionFailure;
type UnblockResult = { ok: true } | ActionFailure;

export function useBlockedAccounts({ enabled, onSignedOut }: { enabled: boolean; onSignedOut(): void }) {
  const [users, setUsers] = useState<BlockedUser[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [mutatingUserId, setMutatingUserId] = useState<string | null>(null);
  const [mutationKind, setMutationKind] = useState<'block' | 'unblock' | null>(null);

  const loadBlockedUsers = useCallback(async (silent = false): Promise<boolean> => {
    try {
      const result = await blocksRequest('/api/blocks', 'GET');
      const blockedUsers = readBlockList(result);
      if (!blockedUsers) throw new BlocksRequestError('The block settings service returned an unexpected response.', 502);
      setUsers(blockedUsers);
      setLoaded(true);
      setError('');
      return true;
    } catch (requestError) {
      if (requestError instanceof BlocksRequestError && requestError.status === 401) onSignedOut();
      if (!silent) setError(requestError instanceof BlocksRequestError ? requestError.message : 'Could not load blocked users. Try again.');
      return false;
    }
  }, [onSignedOut]);

  useEffect(() => { void loadBlockedUsers(); }, [loadBlockedUsers]);

  useEffect(() => {
    if (!enabled) return;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      try { await loadBlockedUsers(true); }
      finally { inFlight = false; }
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(() => void refresh(), 60_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, loadBlockedUsers]);

  const blockAccount = useCallback(async (userId: string): Promise<BlockResult> => {
    setMutatingUserId(userId);
    setMutationKind('block');
    try {
      const result = await blocksRequest('/api/blocks', 'POST', { userId });
      const blockedUser = readCreatedBlock(result);
      if (!blockedUser) throw new BlocksRequestError('The block settings service returned an unexpected response.', 502);
      setUsers((current) => [blockedUser, ...current.filter((entry) => entry.userId !== userId)]);
      setLoaded(true);
      return { ok: true, blockedUser };
    } catch (requestError) {
      if (requestError instanceof BlocksRequestError && requestError.status === 401) onSignedOut();
      return {
        ok: false,
        message: requestError instanceof BlocksRequestError ? requestError.message : 'Could not block that account. Try again.',
      };
    } finally {
      setMutatingUserId(null);
      setMutationKind(null);
    }
  }, [onSignedOut]);

  const unblockAccount = useCallback(async (userId: string): Promise<UnblockResult> => {
    setMutatingUserId(userId);
    setMutationKind('unblock');
    try {
      const result = await blocksRequest(`/api/blocks/${encodeURIComponent(userId)}`, 'DELETE');
      if (!readRemovedBlock(result)) throw new BlocksRequestError('The block settings service returned an unexpected response.', 502);
      setUsers((current) => current.filter((entry) => entry.userId !== userId));
      void loadBlockedUsers(true);
      return { ok: true };
    } catch (requestError) {
      if (requestError instanceof BlocksRequestError && requestError.status === 401) onSignedOut();
      return {
        ok: false,
        message: requestError instanceof BlocksRequestError ? requestError.message : 'Could not unblock that account. Try again.',
      };
    } finally {
      setMutatingUserId(null);
      setMutationKind(null);
    }
  }, [loadBlockedUsers, onSignedOut]);

  return {
    users,
    loaded,
    error,
    mutatingUserId: mutationKind === 'unblock' ? mutatingUserId : null,
    loadBlockedUsers,
    blockAccount,
    unblockAccount,
  };
}
