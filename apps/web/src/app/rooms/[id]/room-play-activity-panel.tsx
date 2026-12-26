'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { GameController01Icon, ArrowLeft01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { type ActivityPoint, type ActivityStroke, type RoomActivityCommand, type RoomActivityKind, type RoomActivityResponse, type RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { readRoomPlayActivityResponse } from '../../../../../../packages/contracts/room-play-activity-validation';
import { ArcadeBoard } from '../../../../../../packages/room-arcade-ui/arcade-board';
import styles from './room-play-activity-panel.module.css';

function playPianoNote(pitch: number) {
  try {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = 440 * Math.pow(2, (pitch - 69) / 12);
    gain.gain.value = 0.12;
    osc.connect(gain); gain.connect(ctx.destination); osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.stop(ctx.currentTime + 0.4); osc.onended = () => void ctx.close();
  } catch {}
}

export function RoomPlayActivityPanel({ roomId, initialKind, visible, onClose }: {
  roomId: string; initialKind?: RoomActivityKind; visible: boolean; onClose: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [session, setSession] = useState<RoomActivitySession | null>(null);
  const kind = initialKind ?? 'chess';
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [color, setColor] = useState('#e44747');
  const [cardColor, setCardColor] = useState('red');
  const [raiseExtra, setRaiseExtra] = useState(10);
  const [power, setPower] = useState(70);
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
      setSelected(null); setText('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Activity request failed.'); }
    finally { setBusy(false); }
  }
  const command = (c: RoomActivityCommand) => session && void post('/' + session.id + '/commands', { expectedRevision: session.revision, command: c });
  const state = session?.state;
  useEffect(() => {
    if (state?.type !== 'piano') { lastPianoSequence.current = null; return; }
    if (!state.note) { lastPianoSequence.current = 0; return; }
    if (lastPianoSequence.current === null) { lastPianoSequence.current = state.note.sequence; return; }
    for (const note of state.notes) {
      if (note.sequence > lastPianoSequence.current && note.playerId !== session?.viewerId) playPianoNote(note.pitch);
    }
    lastPianoSequence.current = state.note.sequence;
  }, [state, session?.viewerId]);
  const name = (id: string | null) => session?.players.find((p) => p.id === id)?.name ?? 'Waiting';
  const point = (e: PointerEvent<SVGSVGElement>): ActivityPoint => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1000, (e.clientX-r.left)*1000/r.width)), y: Math.max(0, Math.min(600, (e.clientY-r.top)*600/r.height)) };
  };
  const stroke = (points: ActivityPoint[]): ActivityStroke => ({ id: crypto.randomUUID(), color, width: 5, points });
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
      {state?.type === 'chess' && <div className={styles.chess}>{state.board.map((piece, i) =>
        <button key={i} disabled={busy || state.turnId !== session.viewerId} className={selected === i ? styles.selected : ''} aria-label={'Square ' + (i+1)} onClick={() => {
          if (selected === null) setSelected(i); else if (selected === i) setSelected(null);
          else { command({ type: 'chess-move', from: selected, to: i }); setSelected(null); }
        }}>{({K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'} as Record<string,string>)[piece] ?? ''}</button>)}</div>}
      {state?.type === 'table' && <>
        <p>Turn · {name(state.turnId)}. Select a destination on the table.</p>
        <label>Power <input type="range" min="1" max="100" value={power} onChange={e => setPower(+e.target.value)} /></label>
        <svg className={styles.board} viewBox="0 0 1000 600" onClick={e => {
          const r = e.currentTarget.getBoundingClientRect();
          const to = {x: (e.clientX-r.left)*1000/r.width, y: (e.clientY-r.top)*600/r.height};
          const p = state.pieces.find(x => x.id === session.viewerId) ?? state.pieces.find(x => x.kind === 'cue') ?? state.pieces.find(x => x.kind === 'ball') ?? state.pieces.find(x => x.kind === 'launch');
          if (p) command({type:'shot', from:{x:p.x,y:p.y}, to, power});
        }}>
          {state.goal && <circle cx={state.goal.x} cy={state.goal.y} r="18" fill="#202020" />}
          {state.obstacles?.map((o,i) => <rect key={i} {...o} fill="#796347" />)}
          {state.pieces.map(p => <circle key={p.id} cx={p.x} cy={p.y} r="12" fill={p.color} stroke="#222" />)}
        </svg><p>{Object.entries(state.scores).map(([id,v]) => name(id)+': '+v).join(' · ')}</p>
      </>}
      {state?.type === 'cards' && <>
        <p>{state.phase} · Turn {name(state.turnId)} · Pot {state.pot} · Bet {state.currentBet}</p>
        <p>Discard: {state.discard?.value ?? '—'} · Community: {state.community.map(c => c.value+' '+(c.suit ?? '')).join(', ')}</p>
        {session.kind === 'color-cards' && <label>Wild color <select value={cardColor} onChange={e => setCardColor(e.target.value)}>{['red','blue','green','yellow'].map(c => <option key={c}>{c}</option>)}</select></label>}
        <div className={styles.actions}>{state.hand.map(c => session.kind === 'holdem'
          ? <span key={c.id}>{c.value} {c.suit}</span>
          : <button key={c.id} disabled={busy || state.turnId !== session.viewerId} onClick={() => command({type:'card',cardId:c.id,color:cardColor})}>{c.value} {c.suit ?? c.color}</button>)}
          {session.kind === 'color-cards' && <button disabled={busy || state.turnId !== session.viewerId} onClick={() => command({type:'draw-card'})}>Draw</button>}
          {session.kind === 'holdem' && <>
            <button disabled={busy || state.turnId !== session.viewerId} onClick={() => command({type: state.toCall ? 'call' : 'check'})}>{state.toCall ? 'Call ' + state.toCall : 'Check'}</button>
            <button disabled={busy || state.turnId !== session.viewerId} onClick={() => command({type:'fold'})}>Fold</button>
            <label>Raise by <input type="number" min={10} max={Math.max(10, 1000-state.currentBet)} step={10} value={raiseExtra} onChange={e => setRaiseExtra(+e.target.value)} /></label>
            <button disabled={busy || state.turnId !== session.viewerId || !Number.isInteger(raiseExtra) || raiseExtra < 10 || state.currentBet + raiseExtra > 1000} onClick={() => command({type:'raise',amount:state.currentBet+raiseExtra})}>Raise to {state.currentBet+raiseExtra}</button>
          </>}
        </div>
      </>}
      {state?.type === 'arcade' && <ArcadeBoard state={state} playerId={session.viewerId}
        names={Object.fromEntries(session.players.map(p => [p.id, p.name]))}
        disabled={busy || state.turnId !== session.viewerId} onCommand={c => command(c)} />}
      {(state?.type === 'whiteboard' || state?.type === 'drawing') && <>
        {state.type === 'drawing' && <p>Round {state.round} · {state.prompt ? 'Draw: '+state.prompt : 'Artist: '+name(state.turnId)}</p>}
        <label>Ink <input type="color" value={color} onChange={e => setColor(e.target.value)} /></label>
        <svg className={styles.canvas} viewBox="0 0 1000 600" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {state.strokes.map(polyline)}{draft.length > 0 && polyline(stroke(draft))}
        </svg><div className={styles.actions}><button onClick={() => command({type:'undo'})}>Undo</button><button onClick={() => command({type:'clear'})}>Clear</button></div>
      </>}
      {(state?.type === 'drawing' || state?.type === 'word') && <form onSubmit={e => { e.preventDefault(); command({type:'guess',text}); }}>
        {state.type === 'word' && <p>{state.pattern} · {state.remaining} misses left · Turn {name(state.turnId)}</p>}
        <input value={text} onChange={e => setText(e.target.value)} placeholder={state.type === 'word' ? 'Letter or word' : 'Enter guess'} maxLength={80} />
        <button disabled={busy || state.type === 'word' && state.turnId !== session.viewerId || state.type === 'drawing' && state.turnId === session.viewerId}>Guess letter / drawing</button>
        {state.type === 'word' && <button type="button" disabled={busy || state.turnId !== session.viewerId} onClick={() => command({type:'answer',text})}>Guess word</button>}
        {state.type === 'drawing' && state.guesses.map((g,i) => <p key={i}>{name(g.playerId)} · {g.text}</p>)}
      </form>}
      {state?.type === 'party' && <>
        <p>Round {state.round} · {state.prompt} · {state.phase}</p>
        {state.swatch && <div aria-label="Color sample" style={{ backgroundColor: state.swatch, width: 120, height: 72, borderRadius: 8 }} />}
        <div className={styles.actions}>{state.options.map(o => <button key={o} onClick={() => command({type:'answer',text:o})}>{o}</button>)}</div>
        {state.phase === 'vote' && session.players.map(p => <button key={p.id} onClick={() => command({type:'vote',playerId:p.id})}>{p.name}: {state.submissions[p.id]}</button>)}
      </>}
      {state?.type === 'piano' && <div className={styles.actions}>{Array.from({length:25}, (_,i) => <button key={i} onClick={() => {
        const pitch = 60+i; command({type:'note',pitch});
        playPianoNote(pitch);
      }}>{60+i}</button>)}</div>}
      {state?.type === 'web-view' && <form onSubmit={e => {e.preventDefault(); command({type:'navigate',url:text});}}>
        <input type="url" value={text} onChange={e => setText(e.target.value)} placeholder="https://…" required /><button>Share link</button>
        {state.url && <p><a href={state.url} target="_blank" rel="noreferrer">Open shared link</a></p>}
      </form>}
    </>}
  </section>;
}
