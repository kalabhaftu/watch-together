import { useRef, useState, type FormEvent } from 'react';
import { readInviteFromResponse, type RoomInvite } from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';
import { readInviteInput, readInviteToken } from '../../join/invite-link';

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
  const [copied, setCopied] = useState<boolean | null>(null);
  const copyAttempt = useRef(0);
  const generating = useRef(false);
  const currentInvite = useRef<RoomInvite | null>(null);

  async function generateInvite(allowGuests: boolean, minutes = expiryMinutes, uses = maxUses) {
    if (generating.current) return;
    generating.current = true;
    onBusyChange(true);
    onMessage('');
    copyAttempt.current += 1;
    setCopied(null);
    try {
      const body: Record<string, string | number | boolean> = { expiresInMinutes: Number(minutes) };
      body.maxUses = Number(uses);
      body.allowGuests = allowGuests;
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/invites`, 'POST', body);
      const created = readInviteFromResponse(result);
      const token = created ? readInviteInput(created.inviteUrl, window.location.origin) : null;
      if (!created || !token) {
        throw new RoomRequestError('The room service returned an unexpected invitation.', 502);
      }
      const nextInvite = { ...created, inviteUrl: token.length === 43 ? `/join#invite=${token}` : `/join#${token}` };
      currentInvite.current = nextInvite;
      setInvite(nextInvite);
    } catch (error) {
      onMessage(error instanceof RoomRequestError ? error.message : 'Could not create an invitation. Try again.');
    } finally {
      generating.current = false;
      onBusyChange(false);
    }
  }

  function ensureInvite() {
    const existing = currentInvite.current;
    if (existing && new Date(existing.expiresAt).getTime() > Date.now()) return;
    setExpiryMinutes('1440');
    setMaxUses('10');
    void generateInvite(true, '1440', '10');
  }

  function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const allowGuests = new FormData(event.currentTarget).get('allowGuests') === 'on';
    void generateInvite(allowGuests);
  }

  async function copyInvite(target = invite, format: 'code' | 'link' = 'code') {
    if (!target) return;
    const attempt = ++copyAttempt.current;
    setCopied(null);
    try {
      const link = new URL(target.inviteUrl, window.location.origin);
      const code = readInviteToken(link.toString(), window.location.origin);
      if (!code) throw new Error('Invalid invitation');
      await navigator.clipboard.writeText(format === 'code' ? code : link.toString());
      if (copyAttempt.current !== attempt) return;
      setCopied(true);
      onMessage(format === 'code' ? 'Invitation code copied.' : 'Invitation link copied.');
    } catch {
      if (copyAttempt.current !== attempt) return;
      setCopied(false);
      onMessage('Copy failed. Select the invitation code or link and copy it manually.');
    }
  }

  function clearInviteIfRevoked(inviteId: string) {
    if (invite?.id !== inviteId) return;
    copyAttempt.current += 1;
    currentInvite.current = null;
    setInvite(null);
    setCopied(null);
  }

  return {
    invite,
    expiryMinutes,
    maxUses,
    copied,
    setExpiryMinutes,
    setMaxUses,
    createInvite,
    ensureInvite,
    copyInvite,
    clearInviteIfRevoked,
  };
}
