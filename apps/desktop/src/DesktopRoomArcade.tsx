import { ArcadeBoard } from '../../../packages/room-arcade-ui/arcade-board';
import type { ArcadeCommand, ArcadeState } from '../../../packages/contracts/room-arcade';
import type { ActivityPlayer } from '../../../packages/contracts/room-activities';

export function DesktopRoomArcade({ state, players, accountId, busy, onMove }: {
  state: ArcadeState; players: ActivityPlayer[]; accountId: string; busy: boolean;
  onMove(command: ArcadeCommand): void;
}) {
  return <ArcadeBoard state={state} playerId={accountId} disabled={busy}
    names={Object.fromEntries(players.map(player => [player.id, player.name]))} onCommand={onMove} />;
}
