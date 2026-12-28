'use client';

import { ThemeColorInput } from '../../ui/theme-color-input';
import { HugeiconsIcon } from '@hugeicons/react';
import { PaintBrush01Icon, EraserIcon, ArrowTurnBackwardIcon, Delete02Icon, GameController01Icon } from '@hugeicons/core-free-icons';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { RoomActivityControls } from './room-activity-controls';
import { type ActivityPoint, type ActivityStroke, type RoomActivityCommand, type RoomActivityKind, type RoomActivityResponse, type RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';
import { RoomPartyBoard } from './room-party-board';
import { RoomWordBoard } from './room-word-board';
import { RoomCardTable } from './room-card-table';
import { RoomChessBoard } from './room-chess-board';
import { RoomTableGame } from './room-table-game';
import { RoomPiano, playRoomPianoNote } from './room-piano';
import { useRoomPianoSender } from './use-room-piano-sender';
import { strokeHitsPoint, useRoomBoardCommands } from './use-room-board-commands';
import { useAutoDismiss } from './use-auto-dismiss';
import { ArcadeBoard } from '../../../../../../packages/room-arcade-ui/arcade-board';
import { SharedLinkStage } from '../../../../../../packages/room-activities-ui/shared-link-stage';
import styles from './room-play-activity-panel.module.css';
import { RoomActivityLobby } from './room-activity-lobby';

export function RoomPlayActivityPanel({ roomId, initialKind, initialSession, visible, onClose, onBrowse, onSessionOpened, controlsTarget, roomOwner }: {
  roomId: string; initialKind?: RoomActivityKind; visible: boolean; onClose: () => void;
  onBrowse: () => void;
  controlsTarget: HTMLElement | null; roomOwner: boolean; initialSession: RoomActivitySession | null;
  onSessionOpened(id: string): void;
}) {
  const entry = useRef(false);
  const seenSession = useRef(false);
  const joinedSessions = useRef(new Set<string>());
  const joinAttempts = useRef(new Set<string>());
  const [session, setSession] = useState<RoomActivitySession | null>(initialSession);
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''));
  const [loadError, setLoadError] = useState('');
  const [loaded, setLoaded] = useState(Boolean(initialSession));
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [color, setColor] = useState('#e44747');
  const [inkWidth, setInkWidth] = useState(5);
  const [draft, setDraft] = useState<ActivityPoint[]>([]);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const erased = useRef(new Set<string>());
  const [erasing, setErasing] = useState<Set<string>>(new Set());
  const drawing = useRef<ActivityPoint[]>([]);
  const lastPianoSequence = useRef<number | null>(null);
  const base = '/api/rooms/' + encodeURIComponent(roomId) + '/activities';
  const accept = (data: RoomActivityResponse) => setSession((old) =>
    old && data.session?.id === old.id && data.session.revision < old.revision ? old : data.session);
  const board = useRoomBoardCommands(base, session, accept, setError);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let pending = false;
    let stopped = false;
    const refresh = async () => {
      if (pending || stopped) return;
      pending = true;
      try {
        const r = await fetch(base + '/current', { cache: 'no-store' });
        if (!r.ok) {
          if ([401, 403, 404].includes(r.status)) stopped = true;
          throw new Error(r.status === 401 ? 'Sign in again to use room activities.' :
            r.status === 403 ? 'You no longer have access to this room.' :
            r.status === 404 ? 'Activities are unavailable. Check that the room service is up to date.' :
            'Could not load the activity. Try again.');
        }
        const data = readRoomPlayActivityResponse(await r.json());
        if (!data) throw new Error('Invalid activity response.');
        if (alive) { accept(data); setLoadError(''); setLoaded(true); }
      } catch (e) {
        if (alive) { setLoadError(e instanceof Error ? e.message : 'Could not load the activity.'); setLoaded(true); }
      } finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 1500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [base, loadAttempt, visible]);
  async function post(path: string, body: unknown) {
    if (busy) return false;
    setBusy(true); setError('');
    try {
      const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(r.status === 409 ? 'The activity changed. Try again.' : 'Could not update the activity. Try again.');
      const data = readRoomPlayActivityResponse(await r.json());
      if (!data) throw new Error('The activity returned an invalid response. Try again.');
      accept(data);
      if (data.session) onSessionOpened(data.session.id);
      window.dispatchEvent(new CustomEvent('watch:room-activity-changed', { detail: roomId }));
      setText('');
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not reach the activity. Check your connection and try again.'); return false; }
    finally { setBusy(false); }
  }
  const command = (c: RoomActivityCommand) => {
    if (session) void post('/' + session.id + '/commands', { expectedRevision: session.revision, command: c })
      .then(ok => { if (ok && c.type === 'end') onClose(); });
  };
  useEffect(() => {
    if (!visible || !loaded || loadError || busy) return;
    if (!session) {
      if (seenSession.current) { onClose(); return; }
      if (!entry.current && initialKind) {
        entry.current = true;
        void post('', { kind: initialKind });
      }
      return;
    }
    seenSession.current = true;
    entry.current = true;
    if (session.players.some(p => p.id === session.viewerId)) {
      joinedSessions.current.add(session.id);
      return;
    }
    if (joinedSessions.current.has(session.id) || initialKind && initialKind !== session.kind) return;
    const joinable = session.status === 'lobby' || ['whiteboard', 'piano', 'web-view'].includes(session.kind);
    const attempt = session.id + ':' + session.revision;
    if (joinable && !joinAttempts.current.has(attempt)) {
      joinAttempts.current.add(attempt);
      command({ type: 'join' });
    }
  }, [visible, loaded, loadError, busy, session, initialKind]);
  const sendPianoNote = useRoomPianoSender(base, session, visible, accept, setError);
  const state = session?.state;
  useEffect(() => {
    if (state?.type !== 'piano') { lastPianoSequence.current = null; return; }
    if (!state.note) { lastPianoSequence.current = 0; return; }
    if (lastPianoSequence.current === null) { lastPianoSequence.current = state.note.sequence; return; }
    for (const note of state.notes) {
      if (note.sequence > lastPianoSequence.current && note.playerId !== session?.viewerId) playRoomPianoNote(note.pitch);
    }
    lastPianoSequence.current = state.note.sequence;
  }, [state, session?.viewerId]);
  const name = (id: string | null) => session?.players.find((p) => p.id === id)?.name ?? 'Waiting';
  const point = (e: PointerEvent<SVGSVGElement>): ActivityPoint => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1000, (e.clientX-r.left)*1000/r.width)), y: Math.max(0, Math.min(600, (e.clientY-r.top)*600/r.height)) };
  };
  const stroke = (points: ActivityPoint[]): ActivityStroke => ({ id: crypto.randomUUID(), color, width: inkWidth, points });
  const eraseAt = (position: ActivityPoint) => {
    for (const s of board.strokes) if (strokeHitsPoint(s, position, Math.max(8, inkWidth * 2))) erased.current.add(s.id);
    setErasing(new Set(erased.current));
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary || e.button !== 0 || busy || state?.type === 'drawing' && state.turnId !== session?.viewerId || !session?.players.some(p => p.id === session.viewerId)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === 'eraser') {
      erased.current = new Set();
      eraseAt(point(e));
      return;
    }
    drawing.current = [point(e)]; setDraft(drawing.current);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (tool === 'eraser' && e.currentTarget.hasPointerCapture(e.pointerId)) { eraseAt(point(e)); return; }
    if (!e.currentTarget.hasPointerCapture(e.pointerId) || !drawing.current.length) return;
    const next = point(e);
    const last = drawing.current[drawing.current.length - 1];
    if (last.x === next.x && last.y === next.y) return;
    // Preserve both endpoints when a long gesture reaches the wire limit.
    if (drawing.current.length >= 128) {
      drawing.current = drawing.current.filter((_, i) => i % 2 === 0 || i === 127);
    }
    drawing.current = [...drawing.current, next]; setDraft(drawing.current);
  };
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    onMove(e);
    if (tool === 'eraser' && erased.current.size) board.enqueue({ type: 'erase-strokes', strokeIds: [...erased.current] });
    else if (drawing.current.length) board.enqueue({ type: 'stroke', stroke: stroke(drawing.current) });
    erased.current.clear(); setErasing(new Set());
    drawing.current = []; setDraft([]);
  };
  const polyline = (s: ActivityStroke) => s.points.length === 1 ? <circle key={s.id} cx={s.points[0].x} cy={s.points[0].y} r={s.width / 2} fill={s.color} /> : <polyline key={s.id} points={s.points.map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" />;
  return <section className={styles.panel} aria-label="Room activity stage">
    {session && visible && <RoomActivityControls target={controlsTarget} session={session} busy={busy}
      roomOwner={roomOwner} onCommand={command} />}
    {!loaded && <p role="status">Loading activity…</p>}
    {loadError && <div role="alert"><p>{loadError}</p><button type="button" onClick={() => { setLoadError(''); setLoaded(false); setLoadAttempt(n => n + 1); }}>Retry</button></div>}
    {error && <div role="alert"><p>{error}</p><button type="button" onClick={() => {
      entry.current = false; joinAttempts.current.clear(); setError(''); setLoaded(false); setLoadAttempt(n => n + 1);
    }}>Retry</button></div>}
    {loaded && !loadError && !session && <p role="status">{busy || initialKind ? 'Opening activity…' : 'No activity is currently open.'}</p>}
    {session && <>
      {initialKind && initialKind !== session.kind && <p role="status">Another activity is already open. Use Activity options to end it if you have permission.</p>}
      {session.status === 'lobby' && <RoomActivityLobby session={session} />}
      {state?.type === 'chess' && <RoomChessBoard state={state} session={session} disabled={busy} onCommand={command} />}
      {state?.type === 'table' && <RoomTableGame state={state} kind={session.kind}
        viewerId={session.viewerId} turnName={name(state.turnId)} disabled={busy} onCommand={command} />}
      {state?.type === 'cards' && <RoomCardTable state={state} session={session} disabled={busy} onCommand={command} />}
      {state?.type === 'arcade' && <ArcadeBoard state={state} playerId={session.viewerId}
        names={Object.fromEntries(session.players.map(p => [p.id, p.name]))}
        disabled={busy || state.turnId !== session.viewerId} onCommand={c => command(c)} />}
      {(state?.type === 'whiteboard' || state?.type === 'drawing') && <>
        {state.type === 'drawing' && <p>Round {state.round} · {state.prompt ? 'Draw: '+state.prompt : 'Artist: '+name(state.turnId)}</p>}
        <div className={styles.inkTools} aria-label="Drawing tools">
          <button type="button" aria-label="Brush" title="Brush" aria-pressed={tool === 'brush'} onClick={() => setTool('brush')}><HugeiconsIcon icon={PaintBrush01Icon} size={18} /></button>
          <button type="button" aria-label="Stroke eraser" title="Stroke eraser" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}><HugeiconsIcon icon={EraserIcon} size={18} /></button>
          <div><label htmlFor="custom-ink-color">Ink color</label>
            <ThemeColorInput id="custom-ink-color" value={color}
              onChange={value => { if (/^#[0-9a-f]{6}$/i.test(value)) setColor(value); }} /></div>
          <label>Brush size <input type="range" min="1" max="24" value={inkWidth} onChange={e => setInkWidth(+e.target.value)} /></label>
        </div>
        <svg className={styles.canvas} viewBox="0 0 1000 600" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={e => { if (!e.isPrimary) return; drawing.current = []; erased.current.clear(); setErasing(new Set()); setDraft([]); }}>
          {board.strokes.filter(s => !erasing.has(s.id)).map(polyline)}{draft.length > 0 && polyline({ id: 'preview', color, width: inkWidth, points: draft })}
        </svg><div className={styles.actions}><button disabled={busy || board.hasPending || !session.players.some(p => p.id === session.viewerId)} onClick={() => command({type:'undo'})}><HugeiconsIcon icon={ArrowTurnBackwardIcon} size={16} /> Undo my stroke</button>
          {(session.hostId === session.viewerId || state.type === 'drawing' && state.turnId === session.viewerId) &&
            <button disabled={busy || board.hasPending} onClick={() => command({type:'clear'})}><HugeiconsIcon icon={Delete02Icon} size={16} /> Clear board</button>}</div>
      </>}
      {state?.type === 'word' && <RoomWordBoard state={state} canGuess={!busy && state.turnId === session.viewerId}
        turnName={name(state.turnId)} onCommand={command} />}
      {state?.type === 'drawing' && <form onSubmit={e => { e.preventDefault(); command({type:'guess',text}); }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Guess the drawing" aria-label="Drawing guess" maxLength={80} />
        <button disabled={busy || !text.trim() || state.turnId === session.viewerId}>Submit guess</button>
        {state.guesses.map((g,i) => <p key={i}>{name(g.playerId)} · {g.text}</p>)}
      </form>}
      {state?.type === 'party' && <RoomPartyBoard state={state} session={session} disabled={busy} onCommand={command} />}
      {state?.type === 'piano' && <RoomPiano disabled={!session.players.some(p => p.id === session.viewerId)}
        onNote={sendPianoNote} />}
      {state?.type === 'web-view' && <><p>Share an HTTPS link in the player. Everyone opens their own copy of the page. Scrolling and sign-ins stay separate, and some sites block embedding.</p><form onSubmit={e => {e.preventDefault(); command({type:'navigate',url:text});}}>
        <input aria-label="Shared page URL" type="url" value={text} onChange={e => setText(e.target.value)} placeholder="https://…" required /><button>Share link</button>
      </form><SharedLinkStage url={state.url} /></>}
    </>}
    <div className={styles.actions}>
      <button type="button" onClick={onBrowse}><HugeiconsIcon icon={GameController01Icon} size={18} aria-hidden /> Activities</button>
    </div>
  </section>;
}
