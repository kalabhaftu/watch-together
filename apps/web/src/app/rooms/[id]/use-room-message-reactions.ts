'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAutoDismiss } from './use-auto-dismiss';
import {
  ROOM_REACTION_EMOJIS,
  readRoomMessageReactionResponse,
  readRoomReactionMutationResponse,
  type RoomMessageReaction,
  type RoomMessageReactionGroup,
  type RoomReactionEmoji,
} from '../../../../../../packages/contracts/room-reactions';
import { roomRequest, RoomRequestError } from '../../room-request';

const REACTION_RECOVERY_INTERVAL_MS = 60_000;
const REACTION_BATCH_SIZE = 50;

type ReactionState = Record<string, RoomMessageReaction[]>;
type PendingState = Record<string, boolean>;

function reactionKey(messageId: string, emoji: RoomReactionEmoji) {
  return `${messageId}:${emoji}`;
}

function applyReaction(reactions: RoomMessageReaction[], emoji: RoomReactionEmoji, active: boolean) {
  const current = reactions.find((reaction) => reaction.emoji === emoji);
  if (current?.reactedByMe === active) return reactions;

  const next = reactions.filter((reaction) => reaction.emoji !== emoji);
  if (active) {
    next.push({ emoji, count: (current?.count ?? 0) + 1, reactedByMe: true });
  } else if (current && current.count > 1) {
    next.push({ emoji, count: current.count - 1, reactedByMe: false });
  }
  return next.sort((a, b) => ROOM_REACTION_EMOJIS.indexOf(a.emoji) - ROOM_REACTION_EMOJIS.indexOf(b.emoji));
}

function restoreReaction(
  reactions: RoomMessageReaction[],
  emoji: RoomReactionEmoji,
  previous: RoomMessageReaction | undefined,
) {
  return [
    ...reactions.filter((reaction) => reaction.emoji !== emoji),
    ...(previous ? [previous] : []),
  ].sort((a, b) => ROOM_REACTION_EMOJIS.indexOf(a.emoji) - ROOM_REACTION_EMOJIS.indexOf(b.emoji));
}

export function useRoomMessageReactions({
  roomId,
  messageIds,
  enabled,
}: {
  roomId: string;
  messageIds: readonly string[];
  enabled: boolean;
}) {
  const messageIdsKey = messageIds.join(',');
  const stableMessageIds = useMemo(
    () => messageIdsKey ? messageIdsKey.split(',') : [],
    [messageIdsKey],
  );
  const [reactionsByMessage, setReactionsByMessage] = useState<ReactionState>({});
  const reactionsRef = useRef<ReactionState>({});
  const [pendingReactions, setPendingReactions] = useState<PendingState>({});
  const pendingRef = useRef<PendingState>({});
  const [error, setError] = useState('');
  const activeRef = useRef(true);
  const requestRevisionRef = useRef(0);
  useAutoDismiss(error, () => setError(''), 8_000);

  const updateReactions = useCallback((update: (current: ReactionState) => ReactionState) => {
    const next = update(reactionsRef.current);
    reactionsRef.current = next;
    setReactionsByMessage(next);
  }, []);

  const refreshReactions = useCallback(async () => {
    if (!enabled || stableMessageIds.length === 0 || Object.keys(pendingRef.current).length > 0) return;
    const revision = ++requestRevisionRef.current;
    const pages: RoomMessageReactionGroup[] = [];
    try {
      for (let offset = 0; offset < stableMessageIds.length; offset += REACTION_BATCH_SIZE) {
        const batch = stableMessageIds.slice(offset, offset + REACTION_BATCH_SIZE);
        const query = encodeURIComponent(batch.join(','));
        const payload = await roomRequest(
          `/api/rooms/${encodeURIComponent(roomId)}/message-reactions?messageIds=${query}`,
          'GET',
        );
        const response = readRoomMessageReactionResponse(payload, batch);
        if (!response) throw new RoomRequestError('The reaction service returned an unexpected response.', 502);
        pages.push(...response.reactions);
      }
      if (!activeRef.current || revision !== requestRevisionRef.current) return;
      updateReactions((current) => {
        const next: ReactionState = {};
        for (const messageId of stableMessageIds) next[messageId] = current[messageId] ?? [];
        for (const group of pages) next[group.messageId] = group.reactions;
        return next;
      });
      setError((current) => current === 'Reactions could not be refreshed. Try again shortly.' ? '' : current);
    } catch {
      if (activeRef.current && revision === requestRevisionRef.current) {
        setError('Reactions could not be refreshed. Try again shortly.');
      }
    }
  }, [enabled, roomId, stableMessageIds, updateReactions]);

  const refreshRef = useRef(refreshReactions);

  useEffect(() => {
    refreshRef.current = refreshReactions;
  }, [refreshReactions]);

  const handleReactionEvent = useCallback(() => {
    void refreshRef.current();
  }, []);

  const setReactionPending = useCallback((key: string, pending: boolean) => {
    const next = { ...pendingRef.current };
    if (pending) next[key] = true;
    else delete next[key];
    pendingRef.current = next;
    setPendingReactions(next);
  }, []);

  useEffect(() => {
    activeRef.current = true;
    void refreshReactions();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshReactions();
    }, REACTION_RECOVERY_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshReactions();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      activeRef.current = false;
      requestRevisionRef.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshReactions]);

  useEffect(() => {
    reactionsRef.current = {};
    pendingRef.current = {};
    setReactionsByMessage({});
    setPendingReactions({});
    setError('');
  }, [roomId]);

  const toggleReaction = useCallback(async (messageId: string, emoji: RoomReactionEmoji) => {
    if (!enabled || !stableMessageIds.includes(messageId)) return;
    const key = reactionKey(messageId, emoji);
    if (pendingRef.current[key]) return;
    const before = reactionsRef.current[messageId] ?? [];
    const previous = before.find((reaction) => reaction.emoji === emoji);
    const active = !previous?.reactedByMe;
    // An older read must not overwrite the optimistic change while it is being saved.
    requestRevisionRef.current += 1;
    setReactionPending(key, true);
    setError('');
    updateReactions((current) => ({
      ...current,
      [messageId]: applyReaction(current[messageId] ?? [], emoji, active),
    }));

    try {
      const payload = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/reaction`,
        'PATCH',
        { emoji, active },
      );
      const response = readRoomReactionMutationResponse(payload);
      if (!response || response.messageId !== messageId || response.emoji !== emoji || response.active !== active) {
        throw new RoomRequestError('The reaction service returned an unexpected response.', 502);
      }
    } catch {
      updateReactions((current) => ({
        ...current,
        [messageId]: restoreReaction(current[messageId] ?? [], emoji, previous),
      }));
      setError('Reaction could not be saved. Try again shortly.');
    } finally {
      setReactionPending(key, false);
      if (Object.keys(pendingRef.current).length === 0) void refreshRef.current();
    }
  }, [enabled, roomId, stableMessageIds, updateReactions, setReactionPending]);

  return {
    reactionsByMessage,
    pendingReactions,
    error,
    toggleReaction,
    handleReactionEvent,
  };
}
