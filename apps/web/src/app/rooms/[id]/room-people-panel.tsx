'use client';

import type { RoomMember } from '../../room-contracts';
import { RoomMemberList } from './room-member-list';

type PresenceState = 'loading' | 'ready' | 'unavailable';

export function RoomPeoplePanel({
  roomId,
  ownerId,
  members,
  memberPresence,
  memberStatusText,
  hiddenPresenceMembers,
  liveRoomMemberIds,
  presenceState,
  canRemoveMembers,
  onMemberRemoved,
}: {
  roomId: string;
  ownerId: string;
  members: RoomMember[];
  memberPresence: Record<string, 'online' | 'offline'>;
  memberStatusText: Record<string, string>;
  hiddenPresenceMembers: Set<string>;
  liveRoomMemberIds: Set<string>;
  presenceState: PresenceState;
  canRemoveMembers: boolean;
  onMemberRemoved(memberId: string): void;
}) {
  const liveMembers = presenceState === 'ready'
    ? members.filter((member) => liveRoomMemberIds.has(member.userId.toLowerCase()))
    : [];
  return (
    <section className="room-members room-people" aria-labelledby="room-people-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-people-title">People</h3>
          <p>
            {presenceState === 'ready'
              ? liveMembers.length > 0
                ? `${liveMembers.length} here now · Updates every 30 seconds.`
                : 'No one else is in the room right now.'
              : presenceState === 'unavailable'
                ? 'Live presence is unavailable right now.'
                : 'Checking who is here.'}
          </p>
        </div>
        <span className="member-count" aria-label={`${liveMembers.length} people here now`}>
          {presenceState === 'ready' ? liveMembers.length : '—'}
        </span>
      </div>
      <RoomMemberList
        roomId={roomId}
        ownerId={ownerId}
        members={liveMembers}
        canRemoveMembers={canRemoveMembers}
        canBanMembers={false}
        memberPresence={memberPresence}
        memberStatusText={memberStatusText}
        hiddenPresenceMembers={hiddenPresenceMembers}
        presenceState={presenceState}
        onMemberRemoved={onMemberRemoved}
        onMemberBanned={() => {}}
      />
    </section>
  );
}
