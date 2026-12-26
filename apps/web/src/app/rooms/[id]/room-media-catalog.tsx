'use client';

import { VideoDirectory } from './video-directory-view';
import { useState } from 'react';
import { Search01Icon, Link01Icon, ComputerVideoIcon, FolderVideoIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';
import { CatalogArt } from './room-catalog-art';
import type { RoomStreamingService } from './room-streaming-guide';
import styles from './room-media-catalog.module.css';

const services = [
  ['IPTV', 'https://iptv-org.github.io/'],
  ['Netflix', 'https://www.netflix.com/'],
  ['Tubi', 'https://tubitv.com/'],
  ['Prime Video', 'https://www.primevideo.com/'],
  ['Disney+', 'https://www.disneyplus.com/'],
  ['Crunchyroll', 'https://www.crunchyroll.com/'],
  ['Twitch', 'https://www.twitch.tv/'],
  ['Internet Archive', 'https://archive.org/details/movies'],
  ['Spotify', 'https://open.spotify.com/'],
  ['Podcasts', 'https://podcasts.apple.com/'],
  ['Max', 'https://www.max.com/'],
  ['TikTok', 'https://www.tiktok.com/'],
  ['Peacock', 'https://www.peacocktv.com/'],
  ['Hulu', 'https://www.hulu.com/'],
  ['Apple TV', 'https://tv.apple.com/'],
] as const;

const websites = [
  ['The Guardian', 'https://www.theguardian.com/'],
  ['BBC News', 'https://www.bbc.com/news'],
  ['Reuters', 'https://www.reuters.com/'],
  ['CBS News', 'https://www.cbsnews.com/'],
  ['CNN', 'https://www.cnn.com/'],
  ['NBC News', 'https://www.nbcnews.com/'],
  ['Associated Press', 'https://apnews.com/'],
] as const;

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

export function RoomMediaCatalog({ owner, onPick, onSource, onClose, onOpenCallMedia, onOpenBrowser, onOpenActivity, onOpenService }: {
  owner: boolean;
  onPick(url: string, title: string): void;
  onSource(source: 'link' | 'file' | 'library'): void;
  onClose(): void;
  onOpenCallMedia(): void;
  onOpenBrowser(): void;
  onOpenActivity(kind?: RoomActivityKind): void;
  onOpenService(service: RoomStreamingService): void;
}) {
  const [category, setCategory] = useState(owner ? 'Discover' : 'Activities');
  const [search, setSearch] = useState('');
  const [webQuery, setWebQuery] = useState('');
  const [directory, setDirectory] = useState<'IPTV' | 'Internet Archive' | null>(null);
  if (directory && owner) return <VideoDirectory provider={directory} onBack={() => setDirectory(null)} onPick={onPick} />;
  const query = search.trim().toLowerCase();
  function openActivity(kind?: RoomActivityKind) {
    onClose();
    onOpenActivity(kind);
  }
  function openService(service: RoomStreamingService) {
    if (owner && (service[0] === 'Internet Archive' || service[0] === 'IPTV')) {
      setDirectory(service[0]);
      return;
    }
    onClose();
    onOpenService(service);
  }
  const visibleServices = (category === 'Discover' || category === 'Streaming') && services.filter(([name]) => (owner || name !== 'IPTV') && name.toLowerCase().includes(query));
  const visibleWebsites = category === 'Web search' ? websites.filter(([name]) => name.toLowerCase().includes(query)) : [];
  const visibleActivities = activities.filter(item =>
    (category === 'Discover' || category === item.category) && item.name.toLowerCase().includes(query));
  const stageActions = [
    { name: 'Virtual browser', description: 'Open the shared browser stage', open: onOpenBrowser },
    { name: 'Camera and screen share', description: 'Open call media and use the call controls', open: onOpenCallMedia },
  ].filter(item => (category === 'Discover' || category === 'Activities' || category === 'Streaming' && item.name.includes('screen')) && item.name.toLowerCase().includes(query));
  return (
    <section className={styles.catalog} aria-label="Media catalog">
      <div className={styles.intro}><h3>Explore media</h3><p>Choose a source, service or shared activity.</p></div>
      <div className={styles.actions}>
        {owner && <>
          <button type="button" onClick={() => onSource('link')}><HugeiconsIcon icon={Link01Icon} size={18} aria-hidden /> Video link</button>
          <button type="button" onClick={() => onSource('file')}><HugeiconsIcon icon={ComputerVideoIcon} size={18} aria-hidden /> Local file</button>
          <button type="button" onClick={() => onSource('library')}><HugeiconsIcon icon={FolderVideoIcon} size={18} aria-hidden /> My library</button>
        </>}
        <button type="button" onClick={() => openActivity()}>Join current activity</button>
      </div>
      <label className={styles.searchBox}><HugeiconsIcon icon={Search01Icon} size={20} aria-hidden />
        <input className={styles.search} type="search" placeholder="Search media and activities" aria-label="Search media and activities" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <div className={styles.filters} role="group" aria-label="Catalog category">
        {['Discover', 'Streaming', 'Games', 'Activities', 'Web search'].map(name =>
          <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}
      </div>
      {(category === 'Discover' || category === 'Streaming') &&
        ((visibleServices && visibleServices.length > 0) || owner && 'youtube / video link'.includes(query)) && <>
        <h3>Streaming services</h3>
        <div className={styles.grid}>
          {visibleServices && visibleServices.map(item => <button key={item[0]} type="button" onClick={() => openService(item)}>
            <CatalogArt name={item[0]} /><strong>{item[0]}</strong><small>{owner && item[0] === 'IPTV' ? 'Browse channels' : owner && item[0] === 'Internet Archive' ? 'Browse films' : 'Open site and share'}</small>
          </button>)}
          {owner && 'youtube / video link'.includes(query) && <button type="button" onClick={() => onSource('link')}><CatalogArt name="YouTube" /><strong>YouTube / video link</strong><small>Play a supported link</small></button>}
        </div>
      </>}
      {stageActions.length > 0 && <>
        <h3>Room tools</h3>
        <div className={styles.grid}>
          {stageActions.map(item => <button key={item.name} type="button" onClick={() => { onClose(); item.open(); }}>
            <CatalogArt name={item.name} /><strong>{item.name}</strong><small>{item.description}</small>
          </button>)}
        </div>
      </>}
      {visibleActivities.length > 0 && <>
        <h3>{category === 'Discover' ? 'Games and activities' : category}</h3>
        <div className={styles.grid}>
          {visibleActivities.map(item => <button key={item.kind} type="button" onClick={() => openActivity(item.kind)}>
            <CatalogArt name={item.name} kind={item.kind} /><strong>{item.name}</strong><small>{item.category}</small>
          </button>)}
        </div>
      </>}
      {category === 'Web search' && <>
        <form onSubmit={event => {
          event.preventDefault();
          if (webQuery.trim()) openService(['Web search', 'https://www.google.com/search?q=' + encodeURIComponent(webQuery.trim())]);
        }}>
          <label htmlFor="catalog-web-query">Search the web</label>
          <input id="catalog-web-query" className={styles.search} value={webQuery} maxLength={200}
            onChange={event => setWebQuery(event.target.value)} placeholder="Enter a search" required />
          <button type="submit">Open search guide</button>
        </form>
        {visibleWebsites.length > 0 && <div className={styles.grid}>
          {visibleWebsites.map(item => <button key={item[0]} type="button" onClick={() => openService(item)}>
            <CatalogArt name={item[0]} /><strong>{item[0]}</strong><small>Open website and share</small>
          </button>)}
        </div>}
      </>}
      {category === 'Streaming' && !query && owner && <button type="button" onClick={() => onSource('link')}>IPTV or direct stream link</button>}
      {category !== 'Web search' && (!visibleServices || !visibleServices.length) && !visibleActivities.length && !stageActions.length &&
        !(owner && (category === 'Discover' || category === 'Streaming') && 'youtube / video link'.includes(query)) && <p role="status">No matching items.</p>}
    </section>
  );
}
