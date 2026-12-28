'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_DIRECT_MESSAGE_PINS, readDirectMessagePinsResponse, readDirectMessagePinMutationResponse,
  type DirectMessagePin,
} from '../../../../../packages/contracts/direct-message-pins';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import { DirectMessagesError, directMessagesRequest } from './messages-client';

type Scope = {
  key: string;
  pins: DirectMessagePin[];
  loaded: boolean;
  pending: string | null;
  revision: number;
  error: string;
};

function makeScope(key: string): Scope {
  return { key, pins: [], loaded: false, pending: null, revision: 0, error: '' };
}

function pinsPath(id: string) {
  return `/api/direct-messages/conversations/${encodeURIComponent(id)}/pins`;
}

export function useDirectMessagePins({ conversationId, peerId, enabled, messages }: {
  conversationId: string;
  peerId: string;
  enabled: boolean;
  messages: readonly DirectMessage[];
}) {
  const key = `${conversationId}:${peerId}:${enabled}`;
  const scopeRef = useRef<Scope>(makeScope(key));
  if (scopeRef.current.key !== key) scopeRef.current = makeScope(key);
  const [snapshot, setSnapshot] = useState<{ scope: Scope; pins: DirectMessagePin[]; loaded: boolean; pending: string | null; error: string } | null>(null);

  const publish = useCallback((scope: Scope) => {
    if (scopeRef.current === scope) setSnapshot({ scope, pins: [...scope.pins], loaded: scope.loaded, pending: scope.pending, error: scope.error });
  }, []);

  const refresh = useCallback(async (scope: Scope) => {
    if (!enabled || scopeRef.current !== scope || scope.pending) return;
    const revision = ++scope.revision;
    try {
      const payload = await directMessagesRequest(pinsPath(conversationId), 'GET');
      const result = readDirectMessagePinsResponse(payload, conversationId);
      if (!result) throw new DirectMessagesError('Pins could not be loaded.', 502);
      if (scopeRef.current !== scope || scope.revision !== revision) return;
      scope.pins = result.pins;
      scope.loaded = true;
      scope.error = '';
    } catch (cause) {
      if (scopeRef.current !== scope || scope.revision !== revision) return;
      scope.pins = [];
      scope.loaded = false;
      scope.error = cause instanceof DirectMessagesError ? cause.message : 'Pins could not be loaded.';
    }
    publish(scope);
  }, [conversationId, enabled, publish]);

  useEffect(() => {
    if (!enabled) return;
    const scope = scopeRef.current;
    const recover = () => { if (document.visibilityState === 'visible') void refresh(scope); };
    recover();
    const timer = window.setInterval(recover, 30_000);
    window.addEventListener('online', recover);
    document.addEventListener('visibilitychange', recover);
    return () => {
      ++scope.revision;
      window.clearInterval(timer);
      window.removeEventListener('online', recover);
      document.removeEventListener('visibilitychange', recover);
    };
  }, [enabled, refresh]);

  // History changes include edits and deletions, including changes received on reconnect.
  useEffect(() => { if (enabled) void refresh(scopeRef.current); }, [enabled, messages, refresh]);

  const toggle = useCallback(async (message: DirectMessage, pinned: boolean) => {
    const scope = scopeRef.current;
    if (!enabled || message.conversationId !== conversationId || message.deletedAt || !scope.loaded || scope.pending) return;
    if (pinned && scope.pins.length >= MAX_DIRECT_MESSAGE_PINS) {
      scope.error = `This conversation can have up to ${MAX_DIRECT_MESSAGE_PINS} pins.`;
      publish(scope);
      return;
    }
    scope.pending = message.id;
    scope.error = '';
    ++scope.revision;
    publish(scope);
    try {
      const payload = await directMessagesRequest(`${pinsPath(conversationId)}/${encodeURIComponent(message.id)}`, pinned ? 'POST' : 'DELETE');
      const result = readDirectMessagePinMutationResponse(payload);
      if (!result || result.messageId !== message.id || result.pinned !== pinned) {
        throw new DirectMessagesError('The pin service returned an unexpected response.', 502);
      }
    } catch (cause) {
      if (scopeRef.current === scope) scope.error = cause instanceof DirectMessagesError ? cause.message : 'The pin could not be saved.';
    } finally {
      scope.pending = null;
      if (scopeRef.current === scope) {
        const mutationError = scope.error;
        await refresh(scope);
        if (mutationError && scopeRef.current === scope) { scope.error = mutationError; publish(scope); }
      }
    }
  }, [conversationId, enabled, publish, refresh]);

  const current = snapshot?.scope === scopeRef.current ? snapshot : null;
  const deleted = new Set(messages.filter((message) => message.deletedAt).map((message) => message.id));
  const pins = (current?.pins ?? []).filter((pin) => !deleted.has(pin.message.id));
  return { pins, loaded: current?.loaded ?? false, pending: current?.pending ?? null, error: current?.error ?? '', toggle,
    refresh: () => { void refresh(scopeRef.current); } };
}
