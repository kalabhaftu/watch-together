import { useRef } from 'react';
import './styles/room-piano.css';

const keys = Array.from({ length: 37 }, (_, index) => index + 48);
const isBlack = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const shortcuts: Record<string, number> = { a:60,w:61,s:62,e:63,d:64,f:65,t:66,g:67,y:68,h:69,u:70,j:71,k:72,o:73,l:74,p:75,';':76 };

export function DesktopRoomPiano({ disabled, onPlay }: { disabled: boolean; onPlay(pitch: number): void }) {
  const root = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<string>());
  const pointers = useRef(new Map<number, number>());
  const whiteCount = keys.filter(pitch => !isBlack(pitch)).length;
  let whiteIndex = 0;
  return <section className="desktop-piano" aria-label="Shared piano">
    <p>Tap or slide across the keys. Select the keyboard to use A–L and the black-key shortcuts.</p>
    <div className="desktop-piano-keys" ref={root} tabIndex={0} aria-label="Piano keyboard"
      onBlur={() => held.current.clear()}
      onKeyDown={event => {
        const key = event.key.toLowerCase(), pitch = shortcuts[key];
        if (disabled || pitch === undefined || event.ctrlKey || event.metaKey || event.altKey || event.target !== event.currentTarget) return;
        event.preventDefault(); event.stopPropagation();
        if (!held.current.has(key)) { held.current.add(key); onPlay(pitch); }
      }} onKeyUp={event => held.current.delete(event.key.toLowerCase())}
      onLostPointerCapture={event => pointers.current.delete(event.pointerId)}
      onPointerMove={event => {
        if (disabled || !pointers.current.has(event.pointerId)) return;
        const button = document.elementFromPoint(event.clientX, event.clientY)?.closest('button');
        const pitch = Number(button?.dataset.pitch);
        if (!button || !event.currentTarget.contains(button) || !Number.isFinite(pitch) || pointers.current.get(event.pointerId) === pitch) return;
        pointers.current.set(event.pointerId, pitch); onPlay(pitch);
      }}>
      {keys.map(pitch => {
        const black = isBlack(pitch);
        const left = black ? (whiteIndex - .32) / whiteCount * 100 : whiteIndex++ / whiteCount * 100;
        return <button key={pitch} type="button" tabIndex={-1} disabled={disabled} data-pitch={pitch}
          className={black ? 'desktop-piano-black' : 'desktop-piano-white'}
          style={{ left: left + '%', width: (black ? .64 : 1) / whiteCount * 100 + '%' }}
          aria-label={(names[pitch % 12] ?? '') + (Math.floor(pitch / 12) - 1)}
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault(); root.current?.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            pointers.current.set(event.pointerId, pitch); onPlay(pitch);
          }} onClick={event => { if (event.detail === 0) onPlay(pitch); }}>
          <kbd>{Object.keys(shortcuts).find(key => shortcuts[key] === pitch)?.toUpperCase()}</kbd>
          {!black && pitch % 12 === 0 && <span>C{Math.floor(pitch / 12) - 1}</span>}
        </button>;
      })}
    </div>
  </section>;
}
