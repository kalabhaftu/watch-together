import { useCallback, useEffect, useState } from 'react';
import type { RoomInviteListItem } from '../../room-invite-management-contract';
import { RoomRequestError } from '../../room-request';
import { loadActiveRoomInvites, revokeRoomInvite } from './room-invite-management-client';
import { useAutoDismiss } from './use-auto-dismiss';

export function useRoomActiveInvites(roomId: string, enabled: boolean, latestCreatedInviteId: string | null) {
  const [invites, setInvites] = useState<RoomInviteListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revokingId, setRevokingId] = useState<string | null>(null);
  useAutoDismiss(error, () => setError(''), 10_000);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError('');
    try {
      setInvites(await loadActiveRoomInvites(roomId));
    } catch (cause) {
      setError(cause instanceof RoomRequestError ? cause.message : 'Could not load active invitation links.');
    } finally {
      setLoading(false);
    }
  }, [enabled, roomId]);

  useEffect(() => {
    if (!enabled) {
      setInvites([]);
      setLoading(false);
      setError('');
      return;
    }
    void refresh();
  }, [enabled, latestCreatedInviteId, refresh]);

  const revoke = useCallback(async (inviteId: string) => {
    if (!enabled || revokingId !== null) return false;
    setRevokingId(inviteId);
    setError('');
    try {
      await revokeRoomInvite(roomId, inviteId);
      setInvites((current) => current.filter((invite) => invite.id !== inviteId));
      return true;
    } catch (cause) {
      setError(cause instanceof RoomRequestError ? cause.message : 'Could not revoke this invitation link.');
      return false;
    } finally {
      setRevokingId(null);
    }
  }, [enabled, revokingId, roomId]);

  return { invites, loading, error, revokingId, refresh, revoke };
}
