'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { GameController01Icon, ArrowLeft01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { type ActivityPoint, type ActivityStroke, type RoomActivityCommand, type RoomActivityKind, type RoomActivityResponse, type RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';
import { RoomPartyBoard } from './room-party-board';
import { RoomWordBoard } from './room-word-board';
import { RoomCardTable } from './room-card-table';
import { RoomChessBoard } from './room-chess-board';
import { RoomTableGame } from './room-table-game';
import { RoomPiano, playRoomPianoNote } from './room-piano';
import { useRoomPianoSender } from './use-room-piano-sender';
import { useAutoDismiss } from './use-auto-dismiss';
import { ArcadeBoard } from '../../../../../../packages/room-arcade-ui/arcade-board';
import styles from './room-play-activity-panel.module.css';

export function RoomPlayActivityPanel({ roomId, initialKind, visible, onClose }: {
  roomId: string; initialKind?: RoomActivityKind; visible: boolean; onClose: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [session, setSession] = useState<RoomActivitySession | null>(null);
  const kind = initialKind ?? 'chess';
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''));
  const [loadError, setLoadError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [color, setColor] = useState('#e44747');
  const [inkWidth, setInkWidth] = useState(5);
  const [draft, setDraft] = useState<ActivityPoint[]>([]);
  const drawing = useRef<ActivityPoint[]>([]);
  const lastPianoSequence = useRef<number | null>(null);
  const base = '/api/rooms/' + encodeURIComponent(roomId) + '/activities';
  const accept = (data: RoomActivityResponse) => setSession((old) =>
    old && data.session?.id === old.id && data.session.revision < old.revision ? old : data.session);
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
  useEffect(() => {
    if (visible) headingRef.current?.focus({ preventScroll: true });
  }, [visible]);
  async function post(path: string, body: unknown) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(r.status === 409 ? 'Activity changed. Please try again.' : 'Action was not accepted.');
      const data = readRoomPlayActivityResponse(await r.json());
      if (!data) throw new Error('Invalid activity response.');
      accept(data);
      setText('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Activity request failed.'); }
    finally { setBusy(false); }
  }
  const command = (c: RoomActivityCommand) => session && void post('/' + session.id + '/commands', { expectedRevision: session.revision, command: c });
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
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (busy || state?.type === 'drawing' && state.turnId !== session?.viewerId || !session?.players.some(p => p.id === session.viewerId)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = [point(e)]; setDraft(drawing.current);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drawing.current.length || drawing.current.length >= 128) return;
    drawing.current = [...drawing.current, point(e)]; setDraft(drawing.current);
  };
  const onUp = () => {
    if (drawing.current.length) command({ type: 'stroke', stroke: stroke(drawing.current) });
    drawing.current = []; setDraft([]);
  };
  const polyline = (s: ActivityStroke) => <polyline key={s.id} points={s.points.map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" />;
  return <section className={styles.panel} aria-label="Room activity stage">
    <header className={styles.stageHeader}>
      <div className={styles.stageTitle}>
        <span className={styles.lobbyIcon}><HugeiconsIcon icon={GameController01Icon} size={23} aria-hidden /></span>
        <div><h2 ref={headingRef} tabIndex={-1}>{(session?.kind ?? initialKind)?.replaceAll('-', ' ') ?? 'Room activity'}</h2>
          <p>Shared activity</p></div>
      </div>
      <button type="button" onClick={onClose}><HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden /> Back to video</button>
    </header>
    {!loaded && <p role="status">Loading room activity…</p>}
    {loadError && <div role="alert"><p>{loadError}</p><button type="button" onClick={() => { setLoadError(''); setLoaded(false); setLoadAttempt(n => n + 1); }}>Retry</button></div>}
    {loaded && !loadError && !session && (initialKind ? <div className={styles.lobby}>
      <h3>{kind.replaceAll('-', ' ')}</h3>
      <p>Start this activity in the room. Other members can join from the media selector.</p>
      <button type="button" disabled={busy} onClick={() => void post('', { kind })}>Create activity</button>
    </div> : <div className={styles.lobby}><h3>No activity in progress</h3><p>Choose a game or activity from the catalog to start one.</p></div>)}
    {error && <p role="alert">{error}</p>}
    {session && <>
      <div className={styles.sessionInfo}>
        <strong>{session.status === 'lobby' ? 'Lobby' : session.status === 'active' ? 'In progress' : 'Finished'}</strong>
        <span>{session.players.map(p => p.name).join(' · ')}</span>
      </div>
      {initialKind && initialKind !== session.kind && <p>Another activity is open. Join it or ask its host to end it before starting this one.</p>}
      <div className={styles.actions}>{([
        ...(!session.players.some(p => p.id === session.viewerId) && (session.status === 'lobby' || ['whiteboard','piano','web-view'].includes(session.kind)) ? ['join' as const] : []),
        ...(session.players.some(p => p.id === session.viewerId) && session.hostId !== session.viewerId ? ['leave' as const] : []),
        ...(session.hostId === session.viewerId && session.status === 'lobby' && session.players.length >= 2 ? ['start' as const] : []),
        ...(session.hostId === session.viewerId ? ['end' as const] : []),
        ...(session.hostId === session.viewerId && session.status === 'finished' ? ['reset' as const] : []),
      ]).map(type =>
        <button key={type} disabled={busy} onClick={() => command({ type })}>{type}</button>)}</div>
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
          {['#e44747','#e89b35','#35a86c','#397dd8','#8b5cd6','#242424'].map(ink =>
            <button key={ink} type="button" aria-label={'Ink ' + ink} aria-pressed={color === ink}
              style={{ backgroundColor: ink }} onClick={() => setColor(ink)} />)}
          <label>Custom ink <input type="color" value={color} onChange={e => setColor(e.target.value)} /></label>
          <label>Brush size <input type="range" min="1" max="24" value={inkWidth} onChange={e => setInkWidth(+e.target.value)} /></label>
        </div>
        <svg className={styles.canvas} viewBox="0 0 1000 600" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drawing.current = []; setDraft([]); }}>
          {state.strokes.map(polyline)}{draft.length > 0 && polyline(stroke(draft))}
        </svg><div className={styles.actions}><button disabled={busy || !session.players.some(p => p.id === session.viewerId)} onClick={() => command({type:'undo'})}>Undo my stroke</button>
          {(session.hostId === session.viewerId || state.type === 'drawing' && state.turnId === session.viewerId) &&
            <button disabled={busy} onClick={() => command({type:'clear'})}>Clear board</button>}</div>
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
      {state?.type === 'web-view' && <form onSubmit={e => {e.preventDefault(); command({type:'navigate',url:text});}}>
        <input type="url" value={text} onChange={e => setText(e.target.value)} placeholder="https://…" required /><button>Share link</button>
        {state.url && <p><a href={state.url} target="_blank" rel="noreferrer">Open shared link</a></p>}
      </form>}
    </>}
  </section>;
}
