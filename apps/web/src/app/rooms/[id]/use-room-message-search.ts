'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT,
  MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH,
  readRoomMessageSearchResponse,
  type RoomMessageSearchResponse,
} from '../../../../../../packages/contracts/room-message-search';
import { RoomRequestError, roomRequest } from '../../room-request';
import type { ChatMessage } from './room-chat-contracts';
import { useAutoDismiss } from './use-auto-dismiss';

export function useRoomMessageSearch(roomId: string, disabled = false) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''), 8_000);
  const requestSequence = useRef(0);

  const clear = useCallback(() => {
    requestSequence.current += 1;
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
  }, [clear, roomId]);

  useEffect(() => {
    if (disabled) clear();
  }, [clear, disabled]);

  const requestPage = useCallback(async (
    selectedQuery: string,
    cursor: string | null,
    append: boolean,
  ) => {
    if (disabled) return;
    const sequence = ++requestSequence.current;
    if (append) setLoadingOlder(true);
    else {
      setSearching(true);
      setLoadingOlder(false);
    }
    setError('');

    const params = new URLSearchParams({
      query: selectedQuery,
      limit: String(DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT),
    });
    if (cursor) params.set('cursor', cursor);

    try {
      const payload = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/messages/search?${params.toString()}`,
        'GET',
      );
      const result: RoomMessageSearchResponse | null = readRoomMessageSearchResponse(payload, roomId);
      if (!result) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
      if (requestSequence.current !== sequence) return;
      setQuery(selectedQuery);
      setMessages((current) => append ? [...current, ...result.messages] : result.messages);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      if (requestSequence.current !== sequence) return;
      if (!append) {
        setMessages([]);
        setNextCursor(null);
      }
      setError(cause instanceof RoomRequestError
        ? cause.status === 401
          ? 'Your sign-in expired. Sign in again to search room messages.'
          : cause.status === 404
            ? 'You no longer have access to this room.'
            : cause.message
        : 'Room messages could not be searched. Try again.');
    } finally {
      if (requestSequence.current === sequence) {
        setSearching(false);
        setLoadingOlder(false);
      }
    }
  }, [disabled, roomId]);

  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const selectedQuery = draft.trim();
    if (!selectedQuery) {
      setError('Enter a word or phrase to search.');
      setMessages([]);
      setNextCursor(null);
      setQuery('');
      return;
    }
    if (Array.from(selectedQuery).length > MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH) {
      setError(`Search terms can contain up to ${MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH} characters.`);
      return;
    }
    setQuery(selectedQuery);
    setMessages([]);
    setNextCursor(null);
    void requestPage(selectedQuery, null, false);
  }, [draft, requestPage]);

  const loadOlder = useCallback(() => {
    if (!query || !nextCursor || searching || loadingOlder) return;
    void requestPage(query, nextCursor, true);
  }, [loadingOlder, nextCursor, query, requestPage, searching]);

  const refreshActiveSearch = useCallback(async () => {
    if (!query) return;
    await requestPage(query, null, false);
  }, [query, requestPage]);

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
