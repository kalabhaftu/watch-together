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
  presenceState: PresenceState;
  canRemoveMembers: boolean;
  onMemberRemoved(memberId: string): void;
}) {
  const onlineCount = members.filter((member) => memberPresence[member.userId] === 'online').length;
  return (
    <section className="room-members room-people" aria-labelledby="room-people-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-people-title">People</h3>
          <p>
            {presenceState === 'ready'
              ? onlineCount > 0
                ? `${onlineCount} here now · Presence updates every 30 seconds.`
                : 'Presence updates every 30 seconds.'
              : presenceState === 'unavailable'
                ? 'Live presence is unavailable right now.'
                : 'Checking who is here.'}
          </p>
        </div>
        <span className="member-count" aria-label={`${members.length} members`}>
          {members.length}
        </span>
      </div>
      <RoomMemberList
        roomId={roomId}
        ownerId={ownerId}
        members={members}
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
