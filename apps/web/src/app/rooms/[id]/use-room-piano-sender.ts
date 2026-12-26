import { useEffect, useRef } from 'react';
import type { RoomActivityResponse, RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';

export function useRoomPianoSender(base: string, session: RoomActivitySession | null, visible: boolean,
  accept: (data: RoomActivityResponse) => void, reportError: (message: string) => void) {
  const latest = useRef(session);
  const queue = useRef<number[]>([]);
  const running = useRef(false);
  const generation = useRef(0);
  if (session && (!latest.current || session.id !== latest.current.id || session.revision >= latest.current.revision)) latest.current = session;
  if (!session) latest.current = null;
  useEffect(() => {
    return () => { generation.current++; queue.current = []; running.current = false; };
  }, [base, visible, session?.id]);

  async function send(pitch: number) {
    if (!visible || !latest.current || queue.current.length >= 32) return;
    queue.current.push(pitch);
    if (running.current) return;
    running.current = true;
    const currentGeneration = generation.current;
    try {
      while (queue.current.length && currentGeneration === generation.current) {
        const note = queue.current.shift()!;
        let sent = false;
        for (let attempt = 0; attempt < 3; attempt++) {
          const current: RoomActivitySession | null = latest.current;
          if (!current || current.state?.type !== 'piano') return;
          const response = await fetch(base + '/' + current.id + '/commands', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ expectedRevision: current.revision, command: { type: 'note', pitch: note } }),
          });
          if (currentGeneration !== generation.current) return;
          if (response.status === 409) {
            const refresh = await fetch(base + '/current', { cache: 'no-store' });
            if (!refresh.ok) throw new Error('Could not sync the piano.');
            const data = readRoomPlayActivityResponse(await refresh.json());
            if (currentGeneration !== generation.current) return;
            if (!data || data.session?.id !== current.id) throw new Error('The piano session ended.');
            latest.current = data.session; accept(data);
            continue;
          }
          if (!response.ok) throw new Error('Could not share the piano note.');
          const data = readRoomPlayActivityResponse(await response.json());
          if (currentGeneration !== generation.current) return;
          if (!data?.session || data.session.id !== current.id) throw new Error('Invalid piano response.');
          latest.current = data.session; accept(data);
          sent = true;
          break;
        }
        if (!sent) throw new Error('The piano is busy. Try playing again.');
      }
    } catch (error) {
      if (currentGeneration === generation.current) {
        queue.current = [];
        reportError(error instanceof Error ? error.message : 'Could not share the piano note.');
      }
    } finally {
      if (currentGeneration === generation.current) running.current = false;
    }
  }
  return (pitch: number) => void send(pitch);
}
