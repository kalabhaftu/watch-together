'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EscalationDecision, ReportEscalation } from '../../../../../../packages/contracts/room-report-escalations';
import { RoomRequestError } from '../../room-request';
import { useViewer } from '../../viewer';
import { decideReportEscalation, loadReportEscalations } from './report-escalations-client';

export function useReportEscalations() {
  const viewer = useViewer();
  const viewerId = viewer?.id ?? null;
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [items, setItems] = useState<ReportEscalation[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [restricted, setRestricted] = useState<'signed-out' | 'denied' | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const revision = useRef(0);

  const clearRestricted = useCallback((cause: unknown) => {
    if (cause instanceof RoomRequestError && (cause.status === 401 || cause.status === 403)) {
      setItems([]);
      setCursor(null);
      setLoaded(false);
      setRestricted(cause.status === 401 ? 'signed-out' : 'denied');
      return true;
    }
    return false;
  }, []);

  const load = useCallback(async (after: string | null) => {
    if (pending.current) return;
    pending.current = true;
    const current = ++revision.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const page = await loadReportEscalations(after);
      if (revision.current !== current) return;
      setItems((previous) => after
        ? [...previous, ...page.items.filter((item) => !previous.some((existing) => existing.reportId === item.reportId))]
        : page.items);
      setCursor(page.nextCursor);
      setLoaded(true);
      setRestricted(null);
      setNeedsRefresh(false);
    } catch (cause) {
      if (revision.current !== current) return;
      if (!clearRestricted(cause)) {
        setItems([]);
        setCursor(null);
        setLoaded(false);
        setError('Platform reports could not be loaded. Try refreshing.');
        setNeedsRefresh(true);
      }
    } finally {
      if (revision.current === current) { pending.current = false; setBusy(false); }
    }
  }, [clearRestricted]);

  useEffect(() => {
    setScopeId(viewerId);
    setItems([]);
    setCursor(null);
    setLoaded(false);
    setRestricted(null);
    setError('');
    setNotice('');
    setNeedsRefresh(false);
    setBusy(false);
    if (viewerId) void load(null);
    return () => { ++revision.current; pending.current = false; };
  }, [load, viewerId]);

  async function decide(reportId: string, status: EscalationDecision) {
    if (pending.current || needsRefresh) return false;
    pending.current = true;
    const current = ++revision.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await decideReportEscalation(reportId, status);
      if (revision.current !== current) return false;
      setItems((previous) => previous.filter((item) => item.reportId !== reportId));
      setNotice(status === 'resolved' ? 'Escalation resolved.' : 'Escalation dismissed.');
      return true;
    } catch (cause) {
      if (revision.current === current && !clearRestricted(cause)) {
        setItems([]);
        setCursor(null);
        setLoaded(false);
        setNeedsRefresh(true);
        setError('The decision could not be confirmed. Refresh before making another decision.');
      }
      return false;
    } finally {
      if (revision.current === current) { pending.current = false; setBusy(false); }
    }
  }

  const current = viewerId !== null && scopeId === viewerId;
  return { items: current ? items : [], cursor: current ? cursor : null, busy, loaded: current && loaded,
    restricted: viewer === null ? 'signed-out' as const : current ? restricted : null,
    needsRefresh: current && needsRefresh, error: current ? error : '', notice: current ? notice : '',
    refresh: () => load(null), loadMore: () => cursor && load(cursor), decide };
}
