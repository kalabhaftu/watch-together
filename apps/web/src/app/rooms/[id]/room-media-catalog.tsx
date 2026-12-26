'use client';

import { useState } from 'react';
import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';
import { RoomPlayActivityPanel } from './room-play-activity-panel';
import styles from './room-media-catalog.module.css';

const services = [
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

export function RoomMediaCatalog({ roomId, owner, onSource, onClose, onOpenCallMedia, onOpenBrowser }: {
  roomId: string;
  owner: boolean;
  onSource(source: 'link' | 'file' | 'library'): void;
  onClose(): void;
  onOpenCallMedia(): void;
  onOpenBrowser(): void;
}) {
  const [category, setCategory] = useState(owner ? 'Discover' : 'Activities');
  const [search, setSearch] = useState('');
  const [service, setService] = useState<readonly [string, string] | null>(null);
  const [webQuery, setWebQuery] = useState('');
  const [activity, setActivity] = useState<RoomActivityKind | 'current' | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const query = search.trim().toLowerCase();
  if (activity) return <RoomPlayActivityPanel roomId={roomId} initialKind={activity === 'current' ? undefined : activity} onClose={() => setActivity(null)} />;
  if (service) return (
    <section className={styles.guide} aria-label={`Share ${service[0]}`}>
      <button type="button" onClick={() => { setService(null); setPopupBlocked(false); }}>← Back to media</button>
      <h3>Share from {service[0]}</h3>
      <ol>
        <li>Open the official site and sign in if needed. Choose what to watch.</li>
        <li>Return here, join the room call if needed, then choose Share screen.</li>
        <li>Select the site’s tab or window. Enable tab audio if your browser offers it.</li>
      </ol>
      <p>Some services restrict screen capture or audio. Follow the service’s permissions and use the official playback options.</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => {
          const popup = window.open(service[1], '_blank', 'popup,width=1100,height=800');
          if (popup) popup.opener = null;
          setPopupBlocked(!popup);
        }}>Open {service[0]}</button>
        <button type="button" onClick={onClose}>Return to room</button>
      </div>
      {popupBlocked && <p role="status">The popup was blocked. <a href={service[1]} target="_blank" rel="noopener noreferrer">Open the official site</a>.</p>}
    </section>
  );
  const visibleServices = (category === 'Discover' || category === 'Streaming') && services.filter(([name]) => name.toLowerCase().includes(query));
  const visibleWebsites = category === 'Web search' ? websites.filter(([name]) => name.toLowerCase().includes(query)) : [];
  const visibleActivities = activities.filter(item =>
    (category === 'Discover' || category === item.category) && item.name.toLowerCase().includes(query));
  const stageActions = [
    { name: 'Virtual browser', description: 'Open the shared browser stage', open: onOpenBrowser },
    { name: 'Camera and screen share', description: 'Open call media and use the call controls', open: onOpenCallMedia },
  ].filter(item => (category === 'Discover' || category === 'Activities' || category === 'Streaming' && item.name.includes('screen')) && item.name.toLowerCase().includes(query));
  return (
    <section className={styles.catalog} aria-label="Media catalog">
      <div className={styles.actions}>
        {owner && <>
          <button type="button" onClick={() => onSource('link')}>Video link</button>
          <button type="button" onClick={() => onSource('file')}>Local file</button>
          <button type="button" onClick={() => onSource('library')}>My library</button>
        </>}
        <button type="button" onClick={() => setActivity('current')}>Join current activity</button>
      </div>
      <input className={styles.search} type="search" placeholder="Search media and activities" aria-label="Search media and activities" value={search} onChange={event => setSearch(event.target.value)} />
      <div className={styles.filters} role="group" aria-label="Catalog category">
        {['Discover', 'Streaming', 'Games', 'Activities', 'Web search'].map(name =>
          <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}
      </div>
      {(category === 'Discover' || category === 'Streaming') &&
        ((visibleServices && visibleServices.length > 0) || owner && 'youtube / video link'.includes(query)) && <>
        <h3>Streaming services</h3>
        <div className={styles.grid}>
          {visibleServices && visibleServices.map(item => <button key={item[0]} type="button" onClick={() => setService(item)}>
            <strong>{item[0]}</strong><small>Open site and share</small>
          </button>)}
          {owner && 'youtube / video link'.includes(query) && <button type="button" onClick={() => onSource('link')}><strong>YouTube / video link</strong><small>Play a supported link</small></button>}
        </div>
      </>}
      {stageActions.length > 0 && <>
        <h3>Room tools</h3>
        <div className={styles.grid}>
          {stageActions.map(item => <button key={item.name} type="button" onClick={() => { onClose(); item.open(); }}>
            <strong>{item.name}</strong><small>{item.description}</small>
          </button>)}
        </div>
      </>}
      {visibleActivities.length > 0 && <>
        <h3>{category === 'Discover' ? 'Games and activities' : category}</h3>
        <div className={styles.grid}>
          {visibleActivities.map(item => <button key={item.kind} type="button" onClick={() => setActivity(item.kind)}>
            <strong>{item.name}</strong><small>{item.category}</small>
          </button>)}
        </div>
      </>}
      {category === 'Web search' && <>
        <form onSubmit={event => {
          event.preventDefault();
          if (webQuery.trim()) setService(['Web search', 'https://www.google.com/search?q=' + encodeURIComponent(webQuery.trim())]);
        }}>
          <label htmlFor="catalog-web-query">Search the web</label>
          <input id="catalog-web-query" className={styles.search} value={webQuery} maxLength={200}
            onChange={event => setWebQuery(event.target.value)} placeholder="Enter a search" required />
          <button type="submit">Open search guide</button>
        </form>
        {visibleWebsites.length > 0 && <div className={styles.grid}>
          {visibleWebsites.map(item => <button key={item[0]} type="button" onClick={() => setService(item)}>
            <strong>{item[0]}</strong><small>Open website and share</small>
          </button>)}
        </div>}
      </>}
      {category === 'Streaming' && !query && owner && <button type="button" onClick={() => onSource('link')}>IPTV or direct stream link</button>}
      {category !== 'Web search' && (!visibleServices || !visibleServices.length) && !visibleActivities.length && !stageActions.length &&
        !(owner && (category === 'Discover' || category === 'Streaming') && 'youtube / video link'.includes(query)) && <p role="status">No matching items.</p>}
    </section>
  );
}
