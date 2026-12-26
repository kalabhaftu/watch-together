import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { type ActivityPoint, type ActivityStroke, type RoomActivityCommand, type RoomActivityKind } from '../../../packages/contracts/room-activities';
import { DesktopActivityControls } from './DesktopActivityControls';
import { useDesktopRoomPlayActivity } from './useDesktopRoomPlayActivity';
import { openDesktopCatalogLink } from './desktop-room-media-catalog-links';
import { DesktopRoomArcade } from './DesktopRoomArcade';
import { useDesktopArcadePiano } from './useDesktopArcadePiano';

export function DesktopRoomPlayActivity({ roomId, accountId, roomOwner, initialKind, onClose, controlsTarget }: {
  roomId: string; accountId: string; roomOwner: boolean; initialKind?: RoomActivityKind; onClose(): void; controlsTarget: HTMLElement | null;
}) {
  const activity = useDesktopRoomPlayActivity(roomId);
  const { session, error, busy } = activity;
  const entry = useRef(false);
  const seenSession = useRef(false);
  const joinedSessions = useRef(new Set<string>());
  const joinAttempts = useRef(new Set<string>());
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [color, setColor] = useState('#e44747');
  const [cardColor, setCardColor] = useState('red');
  const [power, setPower] = useState(70);
  const [draft, setDraft] = useState<ActivityPoint[]>([]);
  const [linkError, setLinkError] = useState(false);
  const drawing = useRef<ActivityPoint[]>([]);
  const command = (c: RoomActivityCommand) => {
    void activity.command(c).then(ok => { if (ok && c.type === 'end') onClose(); });
  };
  useEffect(() => {
    if (activity.loading || busy || error) return;
    if (!session) {
      if (seenSession.current) { onClose(); return; }
      if (!entry.current && initialKind) { entry.current = true; void activity.create(initialKind); }
      return;
    }
    seenSession.current = true;
    entry.current = true;
    if (session.players.some(p => p.id === session.viewerId)) { joinedSessions.current.add(session.id); return; }
    if (joinedSessions.current.has(session.id) || initialKind && initialKind !== session.kind) return;
    const joinable = session.status === 'lobby' || ['whiteboard','piano','web-view'].includes(session.kind);
    const attempt = session.id + ':' + session.revision;
    if (joinable && !joinAttempts.current.has(attempt)) {
      joinAttempts.current.add(attempt); void activity.command({ type: 'join' });
    }
  }, [activity.loading, busy, error, session, initialKind]);
  const state = session?.state;
  const piano = useDesktopArcadePiano(state?.type === 'piano' ? state : null, accountId);
  const joined = session?.players.some((player) => player.id === accountId) ?? false;
  const name = (id: string | null) => session?.players.find((p) => p.id === id)?.name ?? 'Waiting';
  const point = (e: PointerEvent<SVGSVGElement>): ActivityPoint => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1000, (e.clientX-r.left)*1000/r.width)), y: Math.max(0, Math.min(600, (e.clientY-r.top)*600/r.height)) };
  };
  const stroke = (points: ActivityPoint[]): ActivityStroke => ({ id: crypto.randomUUID(), color, width: 5, points });
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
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
  return <section className="desktop-play-panel">
    {session && <DesktopActivityControls target={controlsTarget} session={session} roomOwner={roomOwner} busy={busy} onCommand={command} />}
    {activity.loading && <p role="status">Opening activity…</p>}
    {error && <div role="alert"><p>{error}</p><button onClick={() => {
      entry.current = false; joinAttempts.current.clear(); void activity.refresh();
    }}>Retry</button></div>}
    {linkError && <p role="alert">The shared link could not be opened.</p>}
    {!activity.loading && !session && !initialKind && <p role="status">No activity is currently open.</p>}
    {session && <>
      {initialKind && initialKind !== session.kind && <p role="status">Another activity is already open.</p>}
      {session.status === 'lobby' && <div role="status">
        <strong>{session.players.length < 2 ? 'Waiting for another player' : 'Starting shortly'}</strong>
        <p>{session.players.map(p => p.name).join(' · ')}</p>
      </div>}
      {state?.type === 'arcade' && <DesktopRoomArcade state={state} players={session.players}
        accountId={accountId} busy={busy} onMove={command} />}
      {state?.type === 'chess' && <div className="desktop-play-chess">{state.board.map((piece, i) =>
        <button key={i} className={selected === i ? 'desktop-play-selected' : ''} aria-label={'Square ' + (i+1)} onClick={() => {
          if (selected === null) setSelected(i); else if (selected === i) setSelected(null);
          else { command({ type: 'chess-move', from: selected, to: i }); setSelected(null); }
        }}>{({K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'} as Record<string,string>)[piece] ?? ''}</button>)}</div>}
      {state?.type === 'table' && <>
        <p>Turn · {name(state.turnId)}. Select a destination on the table.</p>
        <label>Power <input type="range" min="1" max="100" value={power} onChange={e => setPower(+e.target.value)} /></label>
        <svg className="desktop-play-board" viewBox="0 0 1000 600" onClick={e => {
          const r = e.currentTarget.getBoundingClientRect();
          const to = {x: (e.clientX-r.left)*1000/r.width, y: (e.clientY-r.top)*600/r.height};
          const p = state.pieces.find(x => x.kind === 'cue') ?? state.pieces.find(x => x.kind === 'ball') ?? state.pieces[0];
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
        <div className="desktop-play-actions">{state.hand.map(c => session.kind === 'holdem'
          ? <span className="desktop-play-card" key={c.id}>{c.value} {c.suit ?? c.color}</span>
          : <button key={c.id} disabled={busy || state.turnId !== accountId} onClick={() => command({type:'card',cardId:c.id,color:cardColor})}>{c.value} {c.suit ?? c.color}</button>)}
          {session.kind === 'color-cards' && <button disabled={busy || state.turnId !== accountId} onClick={() => command({type:'draw-card'})}>Draw</button>}
          {session.kind === 'holdem' && <>{(['check','call','fold'] as const).map(t => <button key={t}
            disabled={busy || state.turnId !== accountId || (t === 'check' && state.toCall > 0) || (t === 'call' && state.toCall === 0)}
            onClick={() => command({type:t})}>{t === 'call' ? `Call ${state.toCall}` : t}</button>)}
            <button disabled={busy || state.turnId !== accountId || state.currentBet + 10 > 1000 ||
              (state.chips[accountId] ?? 0) <= state.toCall + 10}
              onClick={() => command({type:'raise',amount:state.currentBet + 10})}>Raise to {state.currentBet + 10}</button></>}
        </div>
      </>}
      {(state?.type === 'whiteboard' || state?.type === 'drawing') && <>
        {state.type === 'drawing' && <p>Round {state.round} · {state.prompt ? 'Draw: '+state.prompt : 'Artist: '+name(state.turnId)}</p>}
        <label>Ink <input type="color" value={color} onChange={e => setColor(e.target.value)} /></label>
        <svg className="desktop-play-canvas" viewBox="0 0 1000 600" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {state.strokes.map(polyline)}{draft.length > 0 && polyline(stroke(draft))}
        </svg><div className="desktop-play-actions"><button onClick={() => command({type:'undo'})}>Undo</button><button onClick={() => command({type:'clear'})}>Clear</button></div>
      </>}
      {(state?.type === 'drawing' || state?.type === 'word') && <form onSubmit={e => { e.preventDefault(); command({type:'guess',text}); }}>
        {state.type === 'word' && <p>{state.pattern} · {state.remaining} misses left · Turn {name(state.turnId)}</p>}
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Enter guess" maxLength={80} /><button>Guess</button>
      </form>}
      {state?.type === 'party' && <>
        <p>Round {state.round} · {state.prompt} · {state.phase}</p>
        <div className="desktop-play-actions">{state.options.map(o => <button key={o} onClick={() => command({type:'answer',text:o})}>{o}</button>)}</div>
        {state.phase === 'vote' && session.players.map(p => <button key={p.id} onClick={() => command({type:'vote',playerId:p.id})}>{p.name}: {state.submissions[p.id]}</button>)}
      </>}
      {state?.type === 'piano' && <>
        {!piano.enabled && <button type="button" onClick={() => void piano.enable()}>Enable piano audio</button>}
        <div className="desktop-play-actions">{Array.from({length:25}, (_,i) => <button key={i} disabled={busy || !joined} onClick={() => {
          const pitch = 60+i; piano.play(pitch); command({type:'note',pitch});
        }}>{60+i}</button>)}</div>
      </>}
      {state?.type === 'web-view' && <form onSubmit={e => {e.preventDefault(); command({type:'navigate',url:text});}}>
        <input type="url" value={text} onChange={e => setText(e.target.value)} placeholder="https://…" required /><button>Share link</button>
        {state.url && <p><button type="button" onClick={() => void openDesktopCatalogLink(state.url!).catch(() => setLinkError(true))}>Open shared link</button></p>}
      </form>}
    </>}
  </section>;
}
