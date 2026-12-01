import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isDesktopRoomPasswordFailure } from './desktop-room-password-contract';
import {
  isDesktopDeclinedRoomInvitation,
  readDesktopAcceptedRoom,
  readDesktopRoomInvitations,
  type DesktopRoomInvitation,
} from './desktop-room-invitations';

type LoadState = 'loading' | 'ready' | 'signed-out' | 'unavailable';

function isUnauthorized(error: unknown): boolean {
  if (typeof error === 'string') return /(?:401|unauthori[sz]ed|sign in)/iu.test(error);
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

function readableError(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The room invitations service could not complete the request. Try again.';
}

export function useDesktopRoomInvitations() {
  const [state, setState] = useState<LoadState>('loading');
  const [invitations, setInvitations] = useState<DesktopRoomInvitation[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [passwordPromptId, setPasswordPromptId] = useState<string | null>(null);
  const mountedRef = useRef(false);
  const loadingRef = useRef(false);
  const actionRef = useRef(false);
  const requestVersionRef = useRef(0);

  const refresh = useCallback(async (initial = false) => {
    if (loadingRef.current || actionRef.current) return;
    loadingRef.current = true;
    const version = ++requestVersionRef.current;
    if (initial) setState('loading');
    else setRefreshing(true);
    setError('');
    try {
      const response: unknown = await invoke('desktop_list_room_invitations');
      const next = readDesktopRoomInvitations(response);
      if (!next) throw new Error('The room invitations service returned an unexpected response.');
      if (!mountedRef.current || version !== requestVersionRef.current) return;
      setInvitations(next);
      setState('ready');
    } catch (cause) {
      if (!mountedRef.current || version !== requestVersionRef.current) return;
      if (isUnauthorized(cause)) {
        setInvitations([]);
        setState('signed-out');
      } else {
        setState((current) => current === 'ready' ? current : 'unavailable');
      }
      setError(readableError(cause));
    } finally {
      loadingRef.current = false;
      if (mountedRef.current && version === requestVersionRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh(false);
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(false);
    }, 30_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refresh]);

  const accept = useCallback(async (invitation: DesktopRoomInvitation, password?: string): Promise<string | null> => {
    if (actionRef.current) return null;
    actionRef.current = true;
    requestVersionRef.current += 1;
    setAction(`${invitation.id}:accept`);
    setRefreshing(false);
    setError('');
    setNotice('');
    try {
      const response: unknown = await invoke('desktop_accept_room_invitation', {
        invitationId: invitation.id,
        password: password ?? null,
      });
      const room = readDesktopAcceptedRoom(response);
      if (!room) throw new Error('The room service returned an unexpected response.');
      if (!mountedRef.current) return null;
      setInvitations((current) => current.filter((item) => item.id !== invitation.id));
      setPasswordPromptId(null);
      setNotice(`Joined ${room.name}. Opening the room…`);
      return room.id;
    } catch (cause) {
      if (!mountedRef.current) return null;
      if (isUnauthorized(cause)) setState('signed-out');
      if (isDesktopRoomPasswordFailure(cause)) setPasswordPromptId(invitation.id);
      setError(readableError(cause));
      return null;
    } finally {
      actionRef.current = false;
      if (mountedRef.current) setAction(null);
    }
  }, []);

  const decline = useCallback(async (invitation: DesktopRoomInvitation) => {
    if (actionRef.current) return false;
    actionRef.current = true;
    requestVersionRef.current += 1;
    setAction(`${invitation.id}:decline`);
    setRefreshing(false);
    setError('');
    setNotice('');
    try {
      const response: unknown = await invoke('desktop_decline_room_invitation', { invitationId: invitation.id });
      if (!isDesktopDeclinedRoomInvitation(response)) throw new Error('The room invitations service returned an unexpected response.');
      if (!mountedRef.current) return false;
      setInvitations((current) => current.filter((item) => item.id !== invitation.id));
      setPasswordPromptId((current) => current === invitation.id ? null : current);
      setNotice(`Declined the invitation to ${invitation.roomName}.`);
      return true;
    } catch (cause) {
      if (!mountedRef.current) return false;
      if (isUnauthorized(cause)) setState('signed-out');
      setError(readableError(cause));
      return false;
    } finally {
      actionRef.current = false;
      if (mountedRef.current) setAction(null);
    }
  }, []);

  return { state, invitations, refreshing, action, error, notice, passwordPromptId, refresh, accept, decline };
}
