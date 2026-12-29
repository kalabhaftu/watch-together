'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  readDirectMessageReactionResponse,
  readDirectMessageReactionMutationResponse,
  type DirectMessageReactionGroup,
  type DirectMessageReactionEmoji,
} from '../../../../../packages/contracts/direct-message-reactions';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import { DirectMessagesError, directMessagesRequest } from './messages-client';
import { useVisibleDirectMessageIds } from './use-visible-direct-message-ids';

type Scope = {
  conversationId: string | null;
  groups: Map<string, DirectMessageReactionGroup>;
  versions: Map<string, number>;
  dirty: Set<string>;
  loading: Set<string>;
  pending: Set<string>;
};

function createScope(conversationId: string | null): Scope {
  return { conversationId, groups: new Map(), versions: new Map(), dirty: new Set(), loading: new Set(), pending: new Set() };
}

function reactionPath(conversationId: string) {
  return `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}`;
}

function optimisticGroup(group: DirectMessageReactionGroup, emoji: DirectMessageReactionEmoji, active: boolean): DirectMessageReactionGroup {
  const existing = group.reactions.find((reaction) => reaction.emoji === emoji);
  const count = (existing?.count ?? 0) + (active ? 1 : -1);
  const reactions = group.reactions.filter((reaction) => reaction.emoji !== emoji);
  if (count > 0) reactions.push({ emoji, count, reactedByMe: active });
  return { ...group, reactions };
}

export function useDirectMessageReactions({ conversationId, enabled, canReact, historyRef, messages, onMissingMessages }: {
  conversationId: string | null;
  enabled: boolean;
  canReact: boolean;
  historyRef: RefObject<HTMLOListElement | null>;
  messages: readonly DirectMessage[];
  onMissingMessages(ids: readonly string[]): void | Promise<unknown>;
}) {
  const renderedIds = useVisibleDirectMessageIds(historyRef, conversationId, enabled);
  const visibleIds = useMemo(() => {
    const eligible = new Set(messages.filter((message) => message.conversationId === conversationId && !message.deletedAt)
      .map((message) => message.id));
    return renderedIds.filter((id) => eligible.has(id));
  }, [conversationId, messages, renderedIds]);
  const scopeRef = useRef<Scope>(createScope(conversationId));
  if (scopeRef.current.conversationId !== conversationId) scopeRef.current = createScope(conversationId);
  const [snapshot, setSnapshot] = useState<{ scope: Scope; groups: Map<string, DirectMessageReactionGroup>; pending: Set<string> } | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => { setError(''); }, [conversationId]);
  const publish = useCallback((scope: Scope) => {
    if (scopeRef.current === scope) setSnapshot({ scope, groups: new Map(scope.groups), pending: new Set(scope.pending) });
  }, []);

  const invalidate = useCallback((messageId?: string) => {
    const scope = scopeRef.current;
    const ids = messageId ? [messageId.toLowerCase()] : [...scope.groups.keys(), ...scope.loading];
    for (const id of new Set(ids)) {
      if (!scope.groups.has(id) && !scope.loading.has(id) && !scope.pending.has(id)) continue;
      scope.versions.set(id, (scope.versions.get(id) ?? 0) + 1);
      scope.dirty.add(id);
    }
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !conversationId || document.visibilityState !== 'visible') return;
    const scope = scopeRef.current;
    const ids = visibleIds.filter((id) => (!scope.groups.has(id) || scope.dirty.has(id)) &&
      !scope.loading.has(id) && !scope.pending.has(id));
    for (let offset = 0; offset < ids.length; offset += 50) {
      const batch = ids.slice(offset, offset + 50);
      const versions = new Map(batch.map((id) => [id, scope.versions.get(id) ?? 0]));
      batch.forEach((id) => scope.loading.add(id));
      void (async () => {
        try {
          const payload = await directMessagesRequest(`${reactionPath(conversationId)}/reactions-v2?messageIds=${batch.join(',')}`, 'GET');
          const result = readDirectMessageReactionResponse(payload, batch);
          if (!result) throw new DirectMessagesError('Reactions could not be loaded.', 502);
          if (scopeRef.current !== scope) return;
          for (const group of result.reactions) {
            const id = group.messageId;
            if ((scope.versions.get(id) ?? 0) !== versions.get(id) || scope.pending.has(id)) continue;
            scope.groups.set(id, group);
            scope.dirty.delete(id);
          }
          while (scope.groups.size > 200) {
            const oldest = [...scope.groups.keys()].find((id) => !visibleIds.includes(id) && !scope.pending.has(id));
            if (!oldest) break;
            scope.groups.delete(oldest);
            scope.dirty.delete(oldest);
            scope.versions.delete(oldest);
          }
          setError('');
          publish(scope);
        } catch (cause) {
          if (cause instanceof DirectMessagesError && cause.status === 404 && scopeRef.current === scope) {
            void onMissingMessages(batch);
          }
          if (scopeRef.current === scope) setError('Reactions could not be loaded. Try again.');
        } finally {
          batch.forEach((id) => scope.loading.delete(id));
          if (scopeRef.current === scope && batch.some((id) => (scope.versions.get(id) ?? 0) !== versions.get(id))) {
            setRevision((value) => value + 1);
          }
        }
      })();
    }
  }, [conversationId, enabled, onMissingMessages, publish, revision, visibleIds]);

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => { if (document.visibilityState === 'visible') invalidate(); };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [enabled, invalidate]);

  const toggle = useCallback(async (messageId: string, emoji: DirectMessageReactionEmoji, active: boolean) => {
    const scope = scopeRef.current;
    const before = scope.groups.get(messageId);
    if (!enabled || !canReact || !conversationId || scope.conversationId !== conversationId || !before || scope.pending.has(messageId)) return;
    scope.pending.add(messageId);
    scope.versions.set(messageId, (scope.versions.get(messageId) ?? 0) + 1);
    scope.groups.set(messageId, optimisticGroup(before, emoji, active));
    setError('');
    publish(scope);
    try {
      const payload = await directMessagesRequest(`${reactionPath(conversationId)}/messages/${encodeURIComponent(messageId)}/reaction`, 'PUT', { emoji, active });
      const result = readDirectMessageReactionMutationResponse(payload);
      if (!result || result.messageId !== messageId || result.emoji !== emoji || result.active !== active) {
        throw new DirectMessagesError('The reaction service returned an unexpected response.', 502);
      }
    } catch (cause) {
      if (scopeRef.current === scope) {
        scope.groups.set(messageId, before);
        setError(cause instanceof DirectMessagesError ? cause.message : 'The reaction could not be saved.');
      }
    } finally {
      scope.pending.delete(messageId);
      if (scopeRef.current === scope) {
        publish(scope);
        invalidate(messageId);
      }
    }
  }, [canReact, conversationId, enabled, invalidate, publish]);

  const current = snapshot?.scope === scopeRef.current ? snapshot : null;
  return { groups: current?.groups ?? new Map<string, DirectMessageReactionGroup>(),
    pending: current?.pending ?? new Set<string>(), error, toggle, invalidate };
}
