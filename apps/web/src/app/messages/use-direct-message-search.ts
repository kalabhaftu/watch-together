'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT,
  MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH,
  readDirectMessageSearchResponse,
  type DirectMessageSearchResponse,
} from '../../../../../packages/contracts/direct-message-search';
import { DirectMessagesError, directMessagesRequest } from './messages-client';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';

export function useDirectMessageSearch(conversationId: string | null, disabled = false) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  const activeQuery = useRef('');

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

  useEffect(() => {
    clear();
  }, [clear, conversationId]);

  useEffect(() => {
    if (disabled) clear();
  }, [clear, disabled]);

  const requestPage = useCallback(async (
    selectedQuery: string,
    cursor: string | null,
    append: boolean,
  ) => {
    if (disabled || !conversationId) return;
    const sequence = ++requestSequence.current;
    if (append) setLoadingOlder(true);
    else {
      setSearching(true);
      setLoadingOlder(false);
    }
    setError('');

    const params = new URLSearchParams({
      query: selectedQuery,
      limit: String(DEFAULT_DIRECT_MESSAGE_SEARCH_LIMIT),
    });
    if (cursor) params.set('cursor', cursor);

    try {
      const payload = await directMessagesRequest(
        `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/messages/search?${params.toString()}`,
        'GET',
      );
      const result: DirectMessageSearchResponse | null = readDirectMessageSearchResponse(payload, conversationId);
      if (!result) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
      if (requestSequence.current !== sequence) return;
      activeQuery.current = selectedQuery;
      setQuery(selectedQuery);
      setMessages((current) => append ? [...current, ...result.messages] : result.messages);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      if (requestSequence.current !== sequence) return;
      if (!append || (cause instanceof DirectMessagesError && cause.status === 404)) {
        activeQuery.current = '';
        setQuery('');
        setMessages([]);
        setNextCursor(null);
        if (cause instanceof DirectMessagesError && cause.status === 404) setDraft('');
      }
      setError(cause instanceof DirectMessagesError
        ? cause.status === 401
          ? 'Your sign-in expired. Sign in again to search messages.'
          : cause.status === 404
            ? 'This conversation is no longer available.'
            : cause.message
        : 'Direct messages could not be searched. Try again.');
    } finally {
      if (requestSequence.current === sequence) {
        setSearching(false);
        setLoadingOlder(false);
      }
    }
  }, [conversationId, disabled]);

  const requestPageRef = useRef(requestPage);
  requestPageRef.current = requestPage;

  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const selectedQuery = draft.trim();
    if (!selectedQuery) {
      activeQuery.current = '';
      setError('Enter a word or phrase to search.');
      setMessages([]);
      setNextCursor(null);
      setQuery('');
      return;
    }
    if (Array.from(selectedQuery).length > MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH) {
      setError(`Search terms can contain up to ${MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH} characters.`);
      return;
    }
    activeQuery.current = selectedQuery;
    setQuery(selectedQuery);
    setMessages([]);
    setNextCursor(null);
    void requestPage(selectedQuery, null, false);
  }, [draft, requestPage]);

  const loadOlder = useCallback(() => {
    const selectedQuery = activeQuery.current;
    if (!selectedQuery || !nextCursor || searching || loadingOlder) return;
    void requestPage(selectedQuery, nextCursor, true);
  }, [loadingOlder, nextCursor, requestPage, searching]);

  const refreshActiveSearch = useCallback(() => {
    const selectedQuery = activeQuery.current;
    if (!selectedQuery) return;
    return requestPageRef.current(selectedQuery, null, false);
  }, []);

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
