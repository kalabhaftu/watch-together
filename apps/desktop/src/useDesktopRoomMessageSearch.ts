import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT,
  MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH,
  readRoomMessageSearchQuery,
} from '../../../packages/contracts/room-message-search';
import type { RoomMessage } from '../../../packages/contracts/room-messages';
import { searchDesktopRoomMessages } from './desktop-room-message-search-client';
import { readableRoomMessageError } from './desktop-room-message-utils';

const SEARCH_REFRESH_INTERVAL_MS = 30_000;

export function useDesktopRoomMessageSearch({
  roomId,
  accountId,
  disabled,
}: {
  roomId: string;
  accountId: string;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const [stateAccountId, setStateAccountId] = useState(accountId);
  const requestSequence = useRef(0);
  const activeQuery = useRef('');
  const roomIdRef = useRef(roomId);
  const accountIdRef = useRef(accountId);
  const disabledRef = useRef(disabled);
  const requestPageRef = useRef<(selectedQuery: string, cursor: string | null, append: boolean) => Promise<void>>(async () => undefined);
  roomIdRef.current = roomId;
  accountIdRef.current = accountId;
  disabledRef.current = disabled;
  const accountMatches = stateAccountId.toLowerCase() === accountId.toLowerCase();

  const clear = useCallback(() => {
    requestSequence.current += 1;
    activeQuery.current = '';
    setStateAccountId(accountIdRef.current);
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
    const selectedRoomId = roomIdRef.current;
    const selectedAccountId = accountIdRef.current;
    if (disabledRef.current || !selectedRoomId || !selectedAccountId) return;
    const sequence = ++requestSequence.current;
    if (append) setLoadingOlder(true);
    else {
      setSearching(true);
      setLoadingOlder(false);
    }
    setError('');

    try {
      const result = await searchDesktopRoomMessages(selectedRoomId, selectedQuery, cursor);
      if (requestSequence.current !== sequence ||
        roomIdRef.current.toLowerCase() !== selectedRoomId.toLowerCase() ||
        accountIdRef.current.toLowerCase() !== selectedAccountId.toLowerCase() || disabledRef.current) return;
      activeQuery.current = selectedQuery;
      setStateAccountId(selectedAccountId);
      setQuery(selectedQuery);
      setMessages((current) => append ? [...current, ...result.messages] : result.messages);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      if (requestSequence.current === sequence &&
        roomIdRef.current.toLowerCase() === selectedRoomId.toLowerCase() &&
        accountIdRef.current.toLowerCase() === selectedAccountId.toLowerCase() && !disabledRef.current) {
        setError(readableRoomMessageError(cause));
      }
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
  }, [accountId, clear, roomId, disabled]);

  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = readRoomMessageSearchQuery({
      query: draft,
      limit: DEFAULT_ROOM_MESSAGE_SEARCH_LIMIT,
    });
    if (!parsed) {
      const trimmed = draft.trim();
      activeQuery.current = '';
      setQuery('');
      setMessages([]);
      setNextCursor(null);
      setError(trimmed.length === 0
        ? 'Enter a word or phrase to search.'
        : `Search terms must contain up to ${MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH} characters.`);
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
    if (!selectedQuery || !accountMatches || disabledRef.current || searching || loadingOlder || document.visibilityState !== 'visible') return;
    return requestPageRef.current(selectedQuery, null, false);
  }, [accountMatches, loadingOlder, searching]);

  useEffect(() => {
    if (disabled || !accountMatches || !query) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshActiveSearch();
    };
    const timer = window.setInterval(refresh, SEARCH_REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [accountMatches, disabled, query, refreshActiveSearch]);

  return {
    draft: accountMatches ? draft : '',
    setDraft,
    query: accountMatches ? query : '',
    messages: accountMatches ? messages : [],
    nextCursor: accountMatches ? nextCursor : null,
    searching: accountMatches && searching,
    loadingOlder: accountMatches && loadingOlder,
    error: accountMatches ? error : '',
    submit,
    loadOlder,
    refreshActiveSearch,
    clear,
    disabled: disabled || !accountMatches,
  };
}
