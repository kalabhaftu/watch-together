'use client';

import { useEffect, useRef, useState } from 'react';
import { type ActivityPoint, type ActivityStroke, type RoomActivityCommand, type RoomActivityResponse, type RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';

type BoardCommand = Extract<RoomActivityCommand, { type: 'stroke' | 'erase-strokes' }>;
type Pending = { sessionId: string; command: BoardCommand };

export function useRoomBoardCommands(base: string, session: RoomActivitySession | null,
  accept: (response: RoomActivityResponse) => void, reportError: (message: string) => void) {
  const latest = useRef(session);
  const queue = useRef<Pending[]>([]);
  const running = useRef(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const callbacks = useRef({ accept, reportError, base });
  callbacks.current = { accept, reportError, base };
  if (!latest.current || !session || latest.current.id !== session.id || session.revision >= latest.current.revision) latest.current = session;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; queue.current = []; }; }, []);

  async function flush() {
    if (running.current) return;
    running.current = true;
    try {
      while (queue.current.length && mounted.current) {
        const item = queue.current[0]!;
        try {
          for (let attempt = 0; attempt < 2; attempt++) {
            const current = latest.current;
            if (!current || current.id !== item.sessionId) break;
            const response = await fetch(`${callbacks.current.base}/${current.id}/commands`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ expectedRevision: current.revision, command: item.command }),
            });
            if (response.status === 409 && attempt === 0) {
              const refresh = await fetch(callbacks.current.base + '/current', { cache: 'no-store' });
              const data = refresh.ok ? readRoomPlayActivityResponse(await refresh.json()) : null;
              if (!data) throw new Error('Could not refresh the board.');
              latest.current = data.session;
              callbacks.current.accept(data);
              continue;
            }
            const data = response.ok ? readRoomPlayActivityResponse(await response.json()) : null;
            if (!data) throw new Error('The board change could not be saved.');
            if (data.session && (!latest.current || data.session.id !== latest.current.id || data.session.revision >= latest.current.revision)) {
              latest.current = data.session;
            }
            callbacks.current.accept(data);
            break;
          }
        } catch (error) {
          callbacks.current.reportError(error instanceof Error ? error.message : 'The board change could not be saved.');
        }
        if (queue.current[0] === item) queue.current.shift();
        if (mounted.current) setPending([...queue.current]);
      }
    } finally { running.current = false; }
  }

  function enqueue(command: BoardCommand) {
    if (!latest.current) return;
    queue.current.push({ sessionId: latest.current.id, command });
    setPending([...queue.current]);
    void flush();
  }
  const state = session?.state;
  let strokes = state?.type === 'whiteboard' || state?.type === 'drawing' ? [...state.strokes] : [];
  for (const item of pending) {
    if (item.sessionId !== session?.id) continue;
    if (item.command.type === 'stroke') {
      const stroke = item.command.stroke;
      if (!strokes.some(s => s.id === stroke.id)) strokes.push(stroke);
    } else {
      const ids = new Set(item.command.strokeIds);
      strokes = strokes.filter(s => !ids.has(s.id));
    }
  }
  return { strokes, enqueue, hasPending: pending.length > 0 };
}

export function strokeHitsPoint(stroke: ActivityStroke, point: ActivityPoint, radius = 12): boolean {
  const limit = radius + stroke.width / 2;
  for (let i = 0; i < stroke.points.length; i++) {
    const a = stroke.points[i]!;
    const b = stroke.points[i + 1] ?? a;
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy) <= limit) return true;
  }
  return false;
}
