import { invoke } from '@tauri-apps/api/core';
import { useCallback, useState } from 'react';
import type { BlockedAccount } from './desktop-social-contracts';
import { notifyDesktopProfilePhotoAccessChanged } from './desktop-profile-photo-events';
import { useDesktopToast } from './DesktopToastProvider';

type BlockableAccount = { id: string; username: string };

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The messages service could not complete the request.';
}

export function useDesktopBlockActions({
  onBlockCreated,
  onBlockRemoved,
  onRefreshWorkspace,
}: {
  onBlockCreated(account: BlockableAccount, block: BlockedAccount): void;
  onBlockRemoved(userId: string): void;
  onRefreshWorkspace(): Promise<unknown>;
}) {
  const showToast = useDesktopToast();
  const [blockActionId, setBlockActionId] = useState<string | null>(null);
  const [blockFeedback, setBlockFeedback] = useState('');

  const blockAccount = useCallback(async (account: BlockableAccount) => {
    if (blockActionId) return;
    setBlockActionId(account.id);
    setBlockFeedback('');
    try {
      const result = await invoke<{ block: BlockedAccount }>('desktop_create_block', { userId: account.id });
      notifyDesktopProfilePhotoAccessChanged(account.id);
      onBlockCreated(account, result.block);
      setBlockFeedback(`Blocked @${account.username}. The friendship and pending requests were removed; shared rooms remain unchanged.`);
      showToast({ kind: 'success', title: `Blocked @${account.username}`, description: 'The friendship and pending requests were removed. Shared rooms remain unchanged.' });
      await onRefreshWorkspace().catch(() => undefined);
    } catch (error) {
      const message = readableError(error);
      setBlockFeedback(message);
      showToast({ kind: 'error', title: 'Could not block account', description: message });
    } finally {
      setBlockActionId(null);
    }
  }, [blockActionId, onBlockCreated, onRefreshWorkspace, showToast]);

  const unblockAccount = useCallback(async (account: BlockedAccount) => {
    if (blockActionId) return;
    setBlockActionId(account.userId);
    setBlockFeedback('');
    try {
      await invoke<{ removed: true }>('desktop_remove_block', { userId: account.userId });
      notifyDesktopProfilePhotoAccessChanged(account.userId);
      onBlockRemoved(account.userId);
      setBlockFeedback(`Unblocked @${account.username}. Friendship and requests were not restored.`);
      showToast({ kind: 'success', title: `Unblocked @${account.username}`, description: 'Friendship and requests were not restored.' });
      await onRefreshWorkspace().catch(() => undefined);
    } catch (error) {
      const message = readableError(error);
      setBlockFeedback(message);
      showToast({ kind: 'error', title: 'Could not unblock account', description: message });
    } finally {
      setBlockActionId(null);
    }
  }, [blockActionId, onBlockRemoved, onRefreshWorkspace, showToast]);

  return { blockActionId, blockFeedback, blockAccount, unblockAccount };
}
