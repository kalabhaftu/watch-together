'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomMember } from '../../room-contracts';
import { RoomRequestError } from '../../room-request';
import { banRoomMember } from './room-bans-client';
import { removeRoomMember } from './room-members-client';
import { useAutoDismiss } from './use-auto-dismiss';

type Feedback = { kind: 'success' | 'error'; message: string } | null;
type MemberAction = 'remove' | 'ban';

function requestMessage(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

export function useRoomMemberModeration({
  roomId,
  enabled,
  onMemberRemoved,
  onMemberBanned,
}: {
  roomId: string;
  enabled: boolean;
  onMemberRemoved(memberId: string): void;
  onMemberBanned(memberId: string): void;
}) {
  const [pendingMemberId, setPendingMemberId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const pendingRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const onMemberRemovedRef = useRef(onMemberRemoved);
  const onMemberBannedRef = useRef(onMemberBanned);
  useAutoDismiss(feedback, () => setFeedback(null), 8_000);
  onMemberRemovedRef.current = onMemberRemoved;
  onMemberBannedRef.current = onMemberBanned;

  useEffect(() => {
    generationRef.current += 1;
    pendingRef.current = null;
    setPendingMemberId(null);
    setFeedback(null);
    return () => { generationRef.current += 1; };
  }, [roomId]);

  const actOnMember = useCallback(async (member: RoomMember, action: MemberAction) => {
    if (!enabled || pendingRef.current !== null) return;
    pendingRef.current = member.userId;
    setPendingMemberId(member.userId);
    setFeedback(null);
    const generation = generationRef.current;
    try {
      if (action === 'ban') {
        await banRoomMember(roomId, member.userId);
        if (generationRef.current !== generation) return;
        onMemberBannedRef.current(member.userId);
        setFeedback({ kind: 'success', message: `${member.displayName} was banned and removed from the room.` });
      } else {
        await removeRoomMember(roomId, member.userId);
        if (generationRef.current !== generation) return;
        onMemberRemovedRef.current(member.userId);
        setFeedback({ kind: 'success', message: `${member.displayName} was kicked from the room.` });
      }
    } catch (error) {
      if (generationRef.current === generation) {
        setFeedback({
          kind: 'error',
          message: requestMessage(error, action === 'ban' ? 'Could not ban this member. Try again.' : 'Could not kick this member. Try again.'),
        });
      }
    } finally {
      if (generationRef.current === generation) {
        pendingRef.current = null;
        setPendingMemberId(null);
      }
    }
  }, [enabled, roomId]);

  const remove = useCallback((member: RoomMember) => actOnMember(member, 'remove'), [actOnMember]);
  const ban = useCallback((member: RoomMember) => actOnMember(member, 'ban'), [actOnMember]);

  return { pendingMemberId, feedback, remove, ban };
}
