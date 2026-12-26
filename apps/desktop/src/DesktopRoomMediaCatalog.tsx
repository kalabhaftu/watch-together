import { DesktopVideoDirectory } from './DesktopVideoDirectory';
import type { Directory } from '../../../packages/media-catalog/video-directory';
import { useEffect, useRef, useState } from 'react';
import { GameController01Icon, Globe02Icon, Search01Icon, Video01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { RoomActivityKind } from '../../../packages/contracts/room-activities';
import { catalogArtwork } from '../../../packages/room-catalog-ui/catalog-art';
import { DesktopRoomCatalogLibrary } from './DesktopRoomCatalogLibrary';
import { DESKTOP_CATALOG_WEBSITES, DESKTOP_STREAMING_SERVICES, openDesktopCatalogLink } from './desktop-room-media-catalog-links';
import './styles/room-media-catalog.css';

const activities: { kind: RoomActivityKind; name: string; category: 'Games' | 'Activities' }[] = [
  { kind: 'chess', name: 'Chess', category: 'Games' },
  { kind: 'pool', name: 'Pool', category: 'Games' },
  { kind: 'color-cards', name: 'Color cards', category: 'Games' },
  { kind: 'holdem', name: 'Texas hold’em', category: 'Games' },
  { kind: 'table-tennis', name: 'Table tennis', category: 'Games' },
  { kind: 'draw-battle', name: 'Draw battle', category: 'Games' },
  { kind: 'word', name: 'Word game', category: 'Games' },
  { kind: 'retro-party', name: 'Retro party', category: 'Games' },
  { kind: 'party-cards', name: 'Party cards', category: 'Games' },
  { kind: 'lawn-bowls', name: 'Lawn bowls', category: 'Games' },
  { kind: 'shuffleboard', name: 'Shuffleboard', category: 'Games' },
  { kind: 'cornhole', name: 'Cornhole', category: 'Games' },
  { kind: 'mini-golf', name: 'Mini golf', category: 'Games' },
  { kind: 'cosmic-kart', name: 'Cosmic Kart', category: 'Games' },
  { kind: 'blast-arena', name: 'Blast Arena', category: 'Games' },
  { kind: 'piano', name: 'Shared piano', category: 'Activities' },
  { kind: 'whiteboard', name: 'Whiteboard', category: 'Activities' },
  { kind: 'web-view', name: 'Shared link', category: 'Activities' },
];
type Category = 'Discover' | 'Streaming' | 'Games' | 'Activities' | 'Web search';

function CatalogArtwork({ name, kind }: { name: string; kind?: RoomActivityKind }) {
  const src = catalogArtwork(name, kind);
  return <span className="desktop-catalog-art" aria-hidden="true">
    {src ? <img src={src} alt="" /> : <HugeiconsIcon icon={kind ? GameController01Icon : Globe02Icon} size={28} />}
  </span>;
}

export function DesktopRoomMediaCatalog({ accountId, canAdd, onSource, onOpenActivity, onPick }: {
  accountId: string; canAdd: boolean; onSource(source: 'link' | 'file' | 'call'): void;
  onOpenActivity(kind?: RoomActivityKind): void; onPick(url: string, title: string): void;
}) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Category>('Discover');
  const [search, setSearch] = useState('');
  const [service, setService] = useState<readonly [string, string] | null>(null);
  const [webQuery, setWebQuery] = useState('');
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [library, setLibrary] = useState(false);
  const [openError, setOpenError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);
  function close() {
    setOpen(false); setDirectory(null); setService(null); setLibrary(false); setOpenError('');
    setCategory('Discover'); setSearch(''); setWebQuery('');
  }
  function source(kind: 'link' | 'file' | 'call') { close(); onSource(kind); }
  function openActivity(kind?: RoomActivityKind) { close(); onOpenActivity(kind); }
  const query = search.trim().toLowerCase();
  const services = category === 'Discover' || category === 'Streaming'
    ? DESKTOP_STREAMING_SERVICES.filter(([name]) => name.toLowerCase().includes(query)) : [];
  const games = activities.filter((item) => (category === 'Discover' || category === item.category) &&
    item.name.toLowerCase().includes(query));
  return <>
    <button className="secondary-button desktop-catalog-trigger" type="button" onClick={() => setOpen(true)}>
      <HugeiconsIcon icon={Video01Icon} size={19} aria-hidden /> Browse media and activities
    </button>
    {open && <dialog className="desktop-catalog-dialog" ref={dialog} onClose={close}>
      <header className="desktop-catalog-header">
        <h2>Media catalog</h2>
        <button className="text-button" type="button" onClick={close}>Close</button>
      </header>
      <div className="desktop-catalog-content">
        {directory ? <DesktopVideoDirectory provider={directory} onBack={() => setDirectory(null)} onPick={(url, title) => { close(); onPick(url, title); }} /> : service ? <section className="desktop-catalog-guide">
          <button className="text-button" type="button" onClick={() => { setService(null); setOpenError(''); }}>← Back to catalog</button>
          <h3>Share from {service[0]}</h3>
          <ol>
            <li>Open the official site and sign in if needed. Choose what to watch.</li>
            <li>Return to the room, join the call, and choose Share screen.</li>
            <li>Select the site’s window or tab. Enable audio if your system offers it.</li>
          </ol>
          <p>Some services restrict screen capture or audio. Follow the service’s permissions.</p>
          <button className="primary-button" type="button" onClick={() => {
            setOpenError('');
            void openDesktopCatalogLink(service[1]).catch(() => setOpenError('The default browser could not open the site.'));
          }}>Open {service[0]}</button>
          <button className="secondary-button" type="button" onClick={() => source('call')}>Go to call controls</button>
          {openError && <p role="alert">{openError}</p>}
        </section> :
        library ? <section>
          <button className="text-button" type="button" onClick={() => setLibrary(false)}>← Back to catalog</button>
          <DesktopRoomCatalogLibrary accountId={accountId} onChooseFile={() => source('file')} />
        </section> :
        <>
          <div className="desktop-catalog-source-actions">
            {canAdd && <button className="secondary-button" type="button" onClick={() => source('link')}>Video link</button>}
            {canAdd && <button className="secondary-button" type="button" onClick={() => source('file')}>Local file</button>}
            {canAdd && <button className="secondary-button" type="button" onClick={() => setLibrary(true)}>My library</button>}
            <button className="secondary-button" type="button" onClick={() => openActivity()}>Join current activity</button>
          </div>
          <label className="desktop-catalog-search">
            <HugeiconsIcon icon={Search01Icon} size={19} aria-hidden />
            <input type="search" aria-label="Search media and activities" placeholder="Search media and activities" value={search} onChange={(e) => setSearch(e.currentTarget.value)} />
          </label>
          <nav className="desktop-catalog-filters" aria-label="Catalog categories">
            {(['Discover', 'Streaming', 'Games', 'Activities', 'Web search'] as const).map((name) =>
              <button key={name} className="text-button" type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}
          </nav>
          {services.length > 0 && <section><h3>Streaming services</h3><div className="desktop-catalog-list">
            {services.map((item) => <button key={item[0]} type="button" onClick={() => { if (canAdd && (item[0] === 'IPTV' || item[0] === 'Internet Archive')) setDirectory(item[0]); else setService(item); }}><CatalogArtwork name={item[0]} /><strong>{item[0]}</strong><small>{canAdd && (item[0] === 'IPTV' || item[0] === 'Internet Archive') ? 'Browse' : 'Share from site'}</small></button>)}
          </div></section>}
          {games.length > 0 && <section><h3>{category === 'Discover' ? 'Games and activities' : category}</h3><div className="desktop-catalog-list">
            {games.map((item) => <button key={item.kind} type="button" onClick={() => openActivity(item.kind)}><CatalogArtwork name={item.name} kind={item.kind} /><strong>{item.name}</strong><small>{item.category}</small></button>)}
          </div></section>}
          {canAdd && category === 'Streaming' && !query && <button className="text-button" type="button" onClick={() => source('link')}>IPTV or direct stream link</button>}
          {category === 'Web search' && <section>
            <form className="desktop-catalog-web-search" onSubmit={(event) => {
              event.preventDefault();
              if (webQuery.trim()) setService(['Web search', 'https://www.google.com/search?q=' + encodeURIComponent(webQuery.trim())]);
            }}>
              <label htmlFor="desktop-catalog-web-query">Search the web</label>
              <input id="desktop-catalog-web-query" value={webQuery} maxLength={200} required onChange={(event) => setWebQuery(event.currentTarget.value)} />
              <button className="secondary-button" type="submit">Open search guide</button>
            </form>
            <div className="desktop-catalog-list">
              {DESKTOP_CATALOG_WEBSITES.filter(([name]) => name.toLowerCase().includes(query)).map((item) =>
                <button key={item[0]} type="button" onClick={() => setService(item)}><CatalogArtwork name={item[0]} /><strong>{item[0]}</strong><small>Open website and share</small></button>)}
            </div>
          </section>}
          {category !== 'Web search' && !services.length && !games.length && <p role="status">No matching items.</p>}
        </>}
      </div>
    </dialog>}
  </>;
}
