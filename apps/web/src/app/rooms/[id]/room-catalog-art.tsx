'use client';

import { useState } from 'react';
import { Billiard01Icon, BrowserIcon, Cards01Icon, ComputerScreenShareIcon, DiceFaces05Icon, GameController01Icon, Globe02Icon, MusicNote01Icon, Target01Icon, Video01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';
import { catalogArtwork } from '../../../../../../packages/room-catalog-ui/catalog-art';
import styles from './room-media-catalog.module.css';

const fallbackIcons: Partial<Record<RoomActivityKind, typeof GameController01Icon>> = {
  pool: Billiard01Icon, holdem: Cards01Icon, 'party-cards': DiceFaces05Icon,
  'lawn-bowls': Target01Icon, shuffleboard: Target01Icon, cornhole: Target01Icon,
  piano: MusicNote01Icon, 'web-view': BrowserIcon,
};

export function CatalogArt({ name, kind }: { name: string; kind?: RoomActivityKind }) {
  const [failedArtwork, setFailedArtwork] = useState<string | null>(null);
  const artwork = catalogArtwork(name, kind);
  if (artwork && artwork !== failedArtwork) return <span className={styles.art} aria-hidden="true">
    <img className={styles.artImage} src={artwork} alt="" width={800} height={600} onError={() => setFailedArtwork(artwork)} />
  </span>;
  const icon = kind ? fallbackIcons[kind] ?? GameController01Icon
    : name === 'Virtual browser' || name === 'Shared link' ? BrowserIcon
    : name === 'Camera and screen share' ? ComputerScreenShareIcon
    : name === 'YouTube' ? Video01Icon : Globe02Icon;
  return <span className={styles.art} data-tone={kind ? 'game' : 'media'} aria-hidden="true">
    <HugeiconsIcon icon={icon} size={30} />
  </span>;
}
