import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DirectMessage } from '../../../packages/contracts/direct-messages';
import type { DirectMessageReactionEmoji, DirectMessageReactionGroup } from '../../../packages/contracts/direct-message-reactions';
import { listDesktopDirectMessageReactions, setDesktopDirectMessageReaction } from './desktop-direct-message-reactions-client';

type ReactionMap = Record<string, DirectMessageReactionGroup['reactions']>;

export function useDesktopDirectMessageReactions({
  conversationId,
  messages,
  enabled,
}: {
  conversationId: string | null;
  messages: readonly DirectMessage[];
  enabled: boolean;
}) {
  const idsKey = messages
    .filter((message) => !message.deletedAt && message.conversationId.toLowerCase() === conversationId?.toLowerCase())
    .map((message) => message.id.toLowerCase()).join(',');
  const ids = useMemo(() => idsKey ? idsKey.split(',') : [], [idsKey]);
  const [reactionsByMessage, setReactionsByMessage] = useState<ReactionMap>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const pendingRef = useRef<Record<string, boolean>>({});
  const revision = useRef(0);
  const scope = useRef(conversationId);
  scope.current = conversationId;

  const refresh = useCallback(async () => {
    if (!enabled || !conversationId || !ids.length || document.visibilityState === 'hidden') return;
    const request = ++revision.current;
    try {
      const groups = await listDesktopDirectMessageReactions(conversationId, ids);
      if (request !== revision.current || scope.current !== conversationId) return;
      setReactionsByMessage(Object.fromEntries(groups.map((group) => [group.messageId, group.reactions])));
      setError('');
    } catch {
      if (request === revision.current && scope.current === conversationId) {
        setError('Reactions could not be refreshed. Try again shortly.');
      }
    }
  }, [conversationId, enabled, ids]);

  useEffect(() => {
    setReactionsByMessage({});
    pendingRef.current = {};
    setPending({});
    setError('');
  }, [conversationId]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      revision.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refresh]);

  const toggle = useCallback(async (messageId: string, emoji: DirectMessageReactionEmoji) => {
    const id = messageId.toLowerCase();
    if (!enabled || !conversationId || !ids.includes(id)) return;
    const key = `${id}:${emoji}`;
    if (pendingRef.current[key]) return;
    const active = !reactionsByMessage[id]?.find((reaction) => reaction.emoji === emoji)?.reactedByMe;
    pendingRef.current = { ...pendingRef.current, [key]: true };
    setPending(pendingRef.current);
    setError('');
    try {
      await setDesktopDirectMessageReaction(conversationId, id, emoji, active);
      if (scope.current === conversationId) await refresh();
    } catch {
      if (scope.current === conversationId) setError('Reaction could not be saved. Try again shortly.');
    } finally {
      if (scope.current === conversationId) {
        const next = { ...pendingRef.current };
        delete next[key];
        pendingRef.current = next;
        setPending(next);
      }
    }
  }, [conversationId, enabled, ids, reactionsByMessage, refresh]);

  return { reactionsByMessage, pending, error, refresh, toggle };
}
