import { Cards01Icon, Chess01Icon, ComputerScreenShareIcon, ComputerVideoIcon, BrowserIcon, GameController01Icon, Globe02Icon, MusicNote01Icon, PaintBoardIcon, Video01Icon, Billiard01Icon, GolfHoleIcon, TableTennisBatIcon, Target01Icon, DiceFaces05Icon, KeyboardIcon, PaintBrush01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';
import styles from './room-media-catalog.module.css';

const activityIcons: Record<RoomActivityKind, typeof Chess01Icon> = {
  chess: Chess01Icon, pool: Billiard01Icon, 'color-cards': Cards01Icon, holdem: Cards01Icon,
  'table-tennis': TableTennisBatIcon, 'draw-battle': PaintBrush01Icon, word: KeyboardIcon,
  'retro-party': GameController01Icon, 'party-cards': DiceFaces05Icon, 'lawn-bowls': Target01Icon,
  shuffleboard: Target01Icon, cornhole: Target01Icon, 'mini-golf': GolfHoleIcon,
  'cosmic-kart': GameController01Icon, 'blast-arena': Target01Icon, piano: MusicNote01Icon,
  whiteboard: PaintBoardIcon, 'web-view': BrowserIcon,
};

const brandColors: Record<string, [string, string]> = {
  Netflix: ['#e50914', '#300b15'], Tubi: ['#ff6868', '#42224d'],
  'Prime Video': ['#77ceff', '#173b64'], 'Disney+': ['#9db8ff', '#12234c'],
  Crunchyroll: ['#ff9a45', '#532912'], Twitch: ['#d1a5ff', '#39245c'],
  'Internet Archive': ['#e5c99f', '#493526'], Spotify: ['#58e58d', '#143925'],
  Max: ['#a6a9ff', '#27267b'], Hulu: ['#65e9a6', '#123b30'],
};

export function CatalogArt({ name, kind }: { name: string; kind?: RoomActivityKind }) {
  const brand = brandColors[name];
  const icon = kind
    ? activityIcons[kind]
    : name === 'Virtual browser' ? BrowserIcon : name === 'Camera and screen share' ? ComputerScreenShareIcon
      : name.includes('YouTube') ? Video01Icon : name.includes('Spotify') || name === 'Podcasts' ? MusicNote01Icon
      : name.includes('News') || name === 'The Guardian' || name === 'Reuters' || name === 'CNN' ? Globe02Icon : ComputerVideoIcon;
  const tone = kind ? (kind === 'piano' ? 'music' : ['whiteboard', 'draw-battle'].includes(kind) ? 'art' : 'game') : 'media';
  return <span className={styles.art} data-tone={tone} aria-hidden="true"
    style={brand ? { color: brand[0], background: 'linear-gradient(135deg, ' + brand[1] + ', #11151d)' } : undefined}>
    {brand ? <span className={styles.wordmark}>{name}</span> : <HugeiconsIcon icon={icon} size={30} />}
  </span>;
}
