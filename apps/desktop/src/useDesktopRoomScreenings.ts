import { useCallback, useEffect, useRef, useState } from 'react';
import type { CreateScreeningRequest, Screening, ScreeningRsvp } from '../../../packages/contracts/scheduled-screenings';
import {
  cancelDesktopRoomScreening, createDesktopRoomScreening, listDesktopRoomScreenings, respondToDesktopRoomScreening,
} from './desktop-room-screenings-client';

function message(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'Could not load or update screenings. Try again.';
}

function upcoming(items: Screening[]): Screening[] {
  return items.filter((item) => item.status === 'scheduled')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
}

function isUncertainCreate(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return true;
  const { status, code } = error as { status?: unknown; code?: unknown };
  if (code === 'invalid_argument' || code === 'api_not_configured') return false;
  return typeof status !== 'number' || status === 408 || status === 425 || status >= 500;
}

export type ScreeningCreateOutcome = 'created' | 'failed' | 'uncertain';
export type ScreeningCreateCheck = 'found' | 'missing' | 'failed';

export function useDesktopRoomScreenings(roomId: string) {
  const [items, setItems] = useState<Screening[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const revision = useRef(0);
  const pending = useRef(false);

  const refresh = useCallback(async () => {
    if (pending.current) return;
    const request = ++revision.current;
    setLoading(true);
    try {
      const result = await listDesktopRoomScreenings(roomId);
      if (revision.current !== request) return;
      setItems(upcoming(result));
      setError('');
    } catch (cause) {
      if (revision.current !== request) return;
      setItems([]);
      setError(message(cause));
    } finally {
      if (revision.current === request) setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(onVisible, 30_000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      ++revision.current;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  async function mutate(
    operation: () => Promise<Screening>,
    success: string,
    onFailure?: (cause: unknown) => void,
  ): Promise<boolean> {
    if (pending.current) return false;
    pending.current = true;
    const request = ++revision.current;
    setBusy(true);
    setLoading(false);
    setError('');
    setNotice('');
    try {
      const result = await operation();
      if (revision.current !== request) return false;
      setItems((previous) => upcoming([...previous.filter((item) => item.id !== result.id), result]));
      setNotice(success);
      return true;
    } catch (cause) {
      if (revision.current === request) {
        setError(message(cause));
        onFailure?.(cause);
      }
      return false;
    } finally {
      pending.current = false;
      if (revision.current === request) setBusy(false);
    }
  }

  async function create(input: CreateScreeningRequest): Promise<ScreeningCreateOutcome> {
    let uncertain = false;
    const created = await mutate(
      () => createDesktopRoomScreening(roomId, input),
      'Screening created.',
      (cause) => { uncertain = isUncertainCreate(cause); },
    );
    return created ? 'created' : uncertain ? 'uncertain' : 'failed';
  }

  async function checkCreate(input: CreateScreeningRequest): Promise<ScreeningCreateCheck> {
    if (pending.current) return 'failed';
    pending.current = true;
    const request = ++revision.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      // The API bounds the upcoming schedule to 50 active screenings per room.
      const result = await listDesktopRoomScreenings(roomId);
      if (revision.current !== request) return 'failed';
      setItems(upcoming(result));
      const found = result.some((item) => item.title === input.title && item.startsAt === input.startsAt);
      if (found) setNotice('A matching screening is on the schedule. Review it before creating another.');
      return found ? 'found' : 'missing';
    } catch (cause) {
      if (revision.current === request) setError(message(cause));
      return 'failed';
    } finally {
      pending.current = false;
      if (revision.current === request) {
        setBusy(false);
        setLoading(false);
      }
    }
  }

  return {
    items, loading, busy, error, notice, refresh, create, checkCreate,
    respond: (id: string, response: ScreeningRsvp) => mutate(() => respondToDesktopRoomScreening(roomId, id, response), 'RSVP updated.'),
    cancel: (id: string) => mutate(() => cancelDesktopRoomScreening(roomId, id), 'Screening cancelled.'),
  };
}
