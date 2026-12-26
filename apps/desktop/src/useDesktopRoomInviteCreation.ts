import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { DesktopAction, Invite, RoomDetail } from './desktop-contracts';
import type { DesktopRoomInviteOptions } from './desktop-room-invite-options';

export function useDesktopRoomInviteCreation({
  selectedRoom,
  setAction,
  setError,
  setNotice,
  readableError,
}: {
  selectedRoom: RoomDetail | null;
  setAction: Dispatch<SetStateAction<DesktopAction>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  readableError(error: unknown): string;
}) {
  const [createdInvite, setCreatedInvite] = useState<(Invite & { allowGuests: boolean }) | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const reset = useCallback(() => {
    setCreatedInvite(null);
    setCopyState('idle');
  }, []);

  const createInvite = useCallback(async ({ expiresInMinutes, maxUses, allowGuests }: DesktopRoomInviteOptions) => {
    if (!selectedRoom) return;
    setAction('invite');
    setError('');
    setNotice('');
    setCopyState('idle');
    setCreatedInvite(null);
    try {
      const result = await invoke<{ invite: Invite }>('desktop_create_invite', {
        roomId: selectedRoom.id,
        expiresInMinutes,
        maxUses,
        allowGuests,
      });
      setCreatedInvite({ ...result.invite, allowGuests });
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setAction(null);
    }
  }, [readableError, selectedRoom, setAction, setError, setNotice]);

  const copyInvite = useCallback(async () => {
    if (!createdInvite) return;
    try {
      await navigator.clipboard.writeText(createdInvite.inviteUrl);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }, [createdInvite]);

  const onInviteRevoked = useCallback((inviteId: string) => {
    if (createdInvite?.id.toLowerCase() !== inviteId.toLowerCase()) return;
    reset();
  }, [createdInvite?.id, reset]);

  return { createdInvite, copyState, createInvite, copyInvite, onInviteRevoked, reset };
}
