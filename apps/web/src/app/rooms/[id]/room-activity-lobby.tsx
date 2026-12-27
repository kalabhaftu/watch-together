import { UserGroupIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { RoomActivitySession } from '../../../../../../packages/contracts/room-activities';
import { CatalogArt } from './room-catalog-art';
import styles from './room-play-activity-panel.module.css';

export function RoomActivityLobby({ session }: { session: RoomActivitySession }) {
  const ready = session.players.length >= 2;
  return <div className={styles.lobby} role="status">
    <div className={styles.lobbyArt}><CatalogArt kind={session.kind} name={session.kind.replaceAll('-', ' ')} /></div>
    <div>
      <strong>{ready ? 'Starting shortly' : 'Open for players'}</strong>
      <p>{ready ? 'The game will start when the joining window closes.' : 'The game starts when another player joins.'}</p>
      <span><HugeiconsIcon icon={UserGroupIcon} size={16} aria-hidden /> {session.players.map(player => player.name).join(' · ')}</span>
    </div>
  </div>;
}
