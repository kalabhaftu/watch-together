import { notFound } from 'next/navigation';
import { isGuestRoomId } from '../../../../../../packages/contracts/room-guest';
import { GuestRoom } from './guest-room';
import styles from './guest-room.module.css';

export default async function GuestRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isGuestRoomId(id)) notFound();
  return (
    <main className={styles.shell}>
      <GuestRoom key={id} roomId={id} />
    </main>
  );
}
