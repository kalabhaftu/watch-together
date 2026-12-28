import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ROOM_REACTION_EMOJIS,
  readRoomMessageReactionResponse,
  readRoomReactionMutationResponse,
  type RoomMessageReaction,
  type RoomMessageReactionGroup,
  type RoomReactionEmoji,
} from '../../../packages/contracts/room-reactions';

const REACTION_BATCH_SIZE = 50;
const RECOVERY_INTERVAL_MS = 60_000;

type ReactionState = Record<string, RoomMessageReaction[]>;
type PendingState = Record<string, boolean>;

function reactionKey(messageId: string, emoji: RoomReactionEmoji): string {
  return `${messageId}:${emoji}`;
}

function sortReactions(reactions: RoomMessageReaction[]): RoomMessageReaction[] {
  return reactions.sort((left, right) => ROOM_REACTION_EMOJIS.indexOf(left.emoji) - ROOM_REACTION_EMOJIS.indexOf(right.emoji));
}

function applyReaction(
  reactions: RoomMessageReaction[],
  emoji: RoomReactionEmoji,
  active: boolean,
): RoomMessageReaction[] {
  const current = reactions.find((reaction) => reaction.emoji === emoji);
  if (current?.reactedByMe === active) return reactions;
  const next = reactions.filter((reaction) => reaction.emoji !== emoji);
  if (active) next.push({ emoji, count: (current?.count ?? 0) + 1, reactedByMe: true });
  else if (current && current.count > 1) next.push({ emoji, count: current.count - 1, reactedByMe: false });
  return sortReactions(next);
}

function restoreReaction(
  reactions: RoomMessageReaction[],
  emoji: RoomReactionEmoji,
  previous: RoomMessageReaction | undefined,
): RoomMessageReaction[] {
  return sortReactions([
    ...reactions.filter((reaction) => reaction.emoji !== emoji),
    ...(previous ? [previous] : []),
  ]);
}

export function useDesktopRoomReactions({
  roomId,
  messageIds,
  enabled,
}: {
  roomId: string;
  messageIds: readonly string[];
  enabled: boolean;
}) {
  const messageIdsKey = messageIds.join(',');
  const stableMessageIds = useMemo(() => messageIdsKey ? messageIdsKey.split(',') : [], [messageIdsKey]);
  const [reactionsByMessage, setReactionsByMessage] = useState<ReactionState>({});
  const reactionsRef = useRef<ReactionState>({});
  const [pendingReactions, setPendingReactions] = useState<PendingState>({});
  const pendingRef = useRef<PendingState>({});
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const roomIdRef = useRef(roomId);
  const requestRevisionRef = useRef(0);
  roomIdRef.current = roomId;

  const updateReactions = useCallback((update: (current: ReactionState) => ReactionState) => {
    const next = update(reactionsRef.current);
    reactionsRef.current = next;
    setReactionsByMessage(next);
  }, []);

  const refreshReactions = useCallback(async () => {
    if (!enabled || stableMessageIds.length === 0 || document.visibilityState === 'hidden' ||
      Object.keys(pendingRef.current).length > 0) return;
    const revision = ++requestRevisionRef.current;
    const groups: RoomMessageReactionGroup[] = [];
    try {
      for (let offset = 0; offset < stableMessageIds.length; offset += REACTION_BATCH_SIZE) {
        const batch = stableMessageIds.slice(offset, offset + REACTION_BATCH_SIZE);
        const result = await invoke<unknown>('desktop_list_room_message_reactions', { roomId, messageIds: batch });
        const response = readRoomMessageReactionResponse(result, batch);
        if (!response) throw new Error('The reaction service returned an unexpected response.');
        groups.push(...response.reactions);
      }
      if (!mountedRef.current || revision !== requestRevisionRef.current) return;
      updateReactions((current) => {
        const next: ReactionState = {};
        for (const messageId of stableMessageIds) next[messageId] = current[messageId] ?? [];
        for (const group of groups) {
          const currentReactions = current[group.messageId] ?? [];
          const incomingByEmoji = new Map(group.reactions.map((reaction) => [reaction.emoji, reaction]));
          for (const emoji of ROOM_REACTION_EMOJIS) {
            if (!pendingRef.current[reactionKey(group.messageId, emoji)]) continue;
            incomingByEmoji.delete(emoji);
            const optimisticReaction = currentReactions.find((reaction) => reaction.emoji === emoji);
            if (optimisticReaction) incomingByEmoji.set(emoji, optimisticReaction);
          }
          next[group.messageId] = sortReactions([...incomingByEmoji.values()]);
        }
        return next;
      });
      setError((current) => current === 'Reactions could not be refreshed. Try again shortly.' ? '' : current);
    } catch {
      if (mountedRef.current && revision === requestRevisionRef.current) {
        setError('Reactions could not be refreshed. Try again shortly.');
      }
    }
  }, [enabled, roomId, stableMessageIds, updateReactions]);

  const refreshRef = useRef(refreshReactions);
  useEffect(() => { refreshRef.current = refreshReactions; }, [refreshReactions]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestRevisionRef.current += 1;
    };
  }, []);

  useEffect(() => {
    void refreshReactions();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshRef.current();
    }, RECOVERY_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      requestRevisionRef.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshReactions]);

  useEffect(() => {
    reactionsRef.current = {};
    pendingRef.current = {};
    setReactionsByMessage({});
    setPendingReactions({});
    setError('');
  }, [roomId]);

  const setReactionPending = useCallback((key: string, pending: boolean) => {
    const next = { ...pendingRef.current };
    if (pending) next[key] = true;
    else delete next[key];
    pendingRef.current = next;
    setPendingReactions(next);
  }, []);

  const toggleReaction = useCallback(async (messageId: string, emoji: RoomReactionEmoji) => {
    if (!enabled || !stableMessageIds.includes(messageId)) return;
    const requestRoomId = roomId;
    const key = reactionKey(messageId, emoji);
    if (pendingRef.current[key]) return;
    const before = reactionsRef.current[messageId] ?? [];
    const previous = before.find((reaction) => reaction.emoji === emoji);
    const active = !previous?.reactedByMe;
    requestRevisionRef.current += 1;
    setReactionPending(key, true);
    setError('');
    updateReactions((current) => ({
      ...current,
      [messageId]: applyReaction(current[messageId] ?? [], emoji, active),
    }));

    try {
      const result = await invoke<unknown>('desktop_set_room_message_reaction', { roomId, messageId, emoji, active });
      const response = readRoomReactionMutationResponse(result);
      if (!response || response.messageId !== messageId.toLowerCase() || response.emoji !== emoji || response.active !== active) {
        throw new Error('The reaction service returned an unexpected response.');
      }
    } catch {
      if (!mountedRef.current || roomIdRef.current !== requestRoomId) return;
      updateReactions((current) => ({
        ...current,
        [messageId]: restoreReaction(current[messageId] ?? [], emoji, previous),
      }));
      setError('Reaction could not be saved. Try again shortly.');
    } finally {
      if (mountedRef.current && roomIdRef.current === requestRoomId) {
        setReactionPending(key, false);
        if (Object.keys(pendingRef.current).length === 0) void refreshRef.current();
      }
    }
  }, [enabled, roomId, setReactionPending, stableMessageIds, updateReactions]);

  return { reactionsByMessage, pendingReactions, error, refreshReactions, toggleReaction };
}
