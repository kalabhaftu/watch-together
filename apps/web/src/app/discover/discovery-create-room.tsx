import Link from 'next/link';
import { catalogRoomName } from '../../../../../packages/contracts/discovery';

export function DiscoveryCreateRoom({ title }: { title: string }) {
  const query = new URLSearchParams({ name: catalogRoomName(title) });
  return (
    <div className="discovery-save-target">
      <Link className="button-secondary" href={`/create?${query.toString()}`}>Create a room for this title</Link>
      <p className="discovery-save-note">Add a playable video link when creating the room.</p>
    </div>
  );
}
