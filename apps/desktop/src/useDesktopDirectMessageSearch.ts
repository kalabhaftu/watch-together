import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT,
  MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH,
  readDirectMessageSearchQuery,
} from '../../../packages/contracts/direct-message-search';
import type { DirectMessage } from '../../../packages/contracts/direct-messages';
import { searchDesktopDirectMessages } from './desktop-direct-message-search-client';
import { readableDirectMessageError } from './desktop-direct-message-utils';

export function useDesktopDirectMessageSearch({
  conversationId,
  disabled,
}: {
  conversationId: string | null;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  const activeQuery = useRef('');
  const conversationIdRef = useRef(conversationId);
  const disabledRef = useRef(disabled);
  const requestPageRef = useRef<(selectedQuery: string, cursor: string | null, append: boolean) => Promise<void>>(async () => undefined);
  conversationIdRef.current = conversationId;
  disabledRef.current = disabled;

  const clear = useCallback(() => {
    requestSequence.current += 1;
    activeQuery.current = '';
    setDraft('');
    setQuery('');
    setMessages([]);
    setNextCursor(null);
    setSearching(false);
    setLoadingOlder(false);
    setError('');
  }, []);

  const requestPage = useCallback(async (
    selectedQuery: string,
    cursor: string | null,
    append: boolean,
  ) => {
    const selectedConversation = conversationIdRef.current;
    if (disabledRef.current || !selectedConversation) return;
    const sequence = ++requestSequence.current;
    if (append) setLoadingOlder(true);
    else {
      setSearching(true);
      setLoadingOlder(false);
    }
    setError('');

    try {
      const result = await searchDesktopDirectMessages(selectedConversation, selectedQuery, cursor);
      if (requestSequence.current !== sequence ||
        conversationIdRef.current?.toLowerCase() !== selectedConversation.toLowerCase() || disabledRef.current) return;
      activeQuery.current = selectedQuery;
      setQuery(selectedQuery);
      setMessages((current) => append ? [...current, ...result.messages] : result.messages);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      if (requestSequence.current !== sequence) return;
      setError(readableDirectMessageError(cause));
    } finally {
      if (requestSequence.current === sequence) {
        setSearching(false);
        setLoadingOlder(false);
      }
    }
  }, []);
  requestPageRef.current = requestPage;

  useEffect(() => {
    clear();
  }, [clear, conversationId, disabled]);

  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = readDirectMessageSearchQuery({
      query: draft,
      limit: DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT,
    });
    if (!parsed) {
      const trimmed = draft.trim();
      activeQuery.current = '';
      setQuery('');
      setMessages([]);
      setNextCursor(null);
      setError(trimmed.length === 0
        ? 'Enter a word or phrase to search.'
        : `Search terms must contain up to ${MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH} characters.`);
      return;
    }
    activeQuery.current = parsed.query;
    setQuery(parsed.query);
    setMessages([]);
    setNextCursor(null);
    void requestPage(parsed.query, null, false);
  }, [draft, requestPage]);

  const loadOlder = useCallback(() => {
    const selectedQuery = activeQuery.current;
    if (!selectedQuery || !nextCursor || searching || loadingOlder || disabledRef.current) return;
    void requestPage(selectedQuery, nextCursor, true);
  }, [loadingOlder, nextCursor, requestPage, searching]);

  const refreshActiveSearch = useCallback(() => {
    const selectedQuery = activeQuery.current;
    if (!selectedQuery || disabledRef.current) return;
    return requestPageRef.current(selectedQuery, null, false);
  }, []);

  useEffect(() => {
    if (disabled || !query) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshActiveSearch();
    };
    const timer = window.setInterval(refresh, 20_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [disabled, query, refreshActiveSearch]);

  return {
    draft,
    setDraft,
    query,
    messages,
    nextCursor,
    searching,
    loadingOlder,
    error,
    submit,
    loadOlder,
    refreshActiveSearch,
    clear,
    disabled,
  };
}
