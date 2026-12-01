import { useState, type FormEvent } from 'react';
import {
  readInviteFromResponse,
  type RoomInvite,
} from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';

function safeInvitePath(value: string): string | null {
  try {
    const link = new URL(value, window.location.origin);
    if (link.origin !== window.location.origin || link.pathname !== '/join' || link.search) return null;
    if (!/^#invite=[A-Za-z0-9_-]{43}$/.test(link.hash)) return null;
    return `${link.pathname}${link.hash}`;
  } catch {
    return null;
  }
}

export function useRoomInviteLinks({
  roomId,
  onBusyChange,
  onMessage,
}: {
  roomId: string;
  onBusyChange: (busy: boolean) => void;
  onMessage: (message: string) => void;
}) {
  const [invite, setInvite] = useState<RoomInvite | null>(null);
  const [expiryMinutes, setExpiryMinutes] = useState('1440');
  const [maxUses, setMaxUses] = useState('10');
  const [copied, setCopied] = useState(false);

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onBusyChange(true);
    onMessage('');
    setInvite(null);
    setCopied(false);
    try {
      const body: Record<string, string | number> = { expiresInMinutes: Number(expiryMinutes) };
      body.maxUses = Number(maxUses);
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/invites`, 'POST', body);
      const created = readInviteFromResponse(result);
      const invitePath = created ? safeInvitePath(created.inviteUrl) : null;
      if (!created || !invitePath) {
        throw new RoomRequestError('The room service returned an unexpected invitation.', 502);
      }
      setInvite({ ...created, inviteUrl: invitePath });
    } catch (error) {
      onMessage(error instanceof RoomRequestError ? error.message : 'Could not create an invitation. Try again.');
    } finally {
      onBusyChange(false);
    }
  }

  async function copyInvite() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(new URL(invite.inviteUrl, window.location.origin).toString());
      setCopied(true);
      onMessage('Invitation link copied.');
    } catch {
      setCopied(false);
      onMessage('Copy is unavailable in this browser. Select and copy the invitation link below.');
    }
  }

  function clearInviteIfRevoked(inviteId: string) {
    if (invite?.id !== inviteId) return;
    setInvite(null);
    setCopied(false);
  }

  return {
    invite,
    expiryMinutes,
    maxUses,
    copied,
    setExpiryMinutes,
    setMaxUses,
    createInvite,
    copyInvite,
    clearInviteIfRevoked,
  };
}
