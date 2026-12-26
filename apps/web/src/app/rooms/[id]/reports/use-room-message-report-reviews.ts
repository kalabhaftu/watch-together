import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomMessageReportDecision, RoomMessageReportReview } from '../../../../../../../packages/contracts/room-message-report-review';
import { decideRoomMessageReport, loadRoomMessageReportReviews } from '../../room-message-report-review-client';
import { RoomRequestError } from '../../../room-request';

function errorMessage(error: unknown): string {
  return error instanceof RoomRequestError ? error.message : 'Could not update report reviews. Refresh and try again.';
}

export function useRoomMessageReportReviews(roomId: string) {
  const [reports, setReports] = useState<RoomMessageReportReview[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const revision = useRef(0);

  const load = useCallback(async (after: string | null) => {
    if (pending.current) return;
    pending.current = true;
    const current = ++revision.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const page = await loadRoomMessageReportReviews(roomId, after);
      if (revision.current !== current) return;
      setReports((previous) => after
        ? [...previous, ...page.reports.filter((report) => !previous.some((item) => item.id === report.id))]
        : page.reports);
      setCursor(page.nextCursor);
      setLoaded(true);
    } catch (cause) {
      if (revision.current !== current) return;
      setReports([]);
      setCursor(null);
      setLoaded(false);
      setError(errorMessage(cause));
    } finally {
      if (revision.current === current) { pending.current = false; setBusy(false); }
    }
  }, [roomId]);

  useEffect(() => {
    void load(null);
    return () => { ++revision.current; pending.current = false; };
  }, [load]);

  async function decide(id: string, status: RoomMessageReportDecision): Promise<boolean> {
    if (pending.current) return false;
    pending.current = true;
    const current = ++revision.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await decideRoomMessageReport(roomId, id, status);
      if (revision.current !== current) return false;
      setReports((previous) => previous.filter((report) => report.id !== id));
      setNotice(status === 'resolved' ? 'Report resolved.' : 'Report dismissed.');
      return true;
    } catch (cause) {
      if (revision.current === current) {
        if (cause instanceof RoomRequestError && (cause.status === 401 || cause.status === 403 || cause.status === 404)) {
          setReports([]); setCursor(null); setLoaded(false);
        }
        setError(errorMessage(cause));
      }
      return false;
    } finally {
      if (revision.current === current) { pending.current = false; setBusy(false); }
    }
  }

  return { reports, cursor, busy, loaded, error, notice, refresh: () => load(null), loadMore: () => cursor && load(cursor), decide };
}
