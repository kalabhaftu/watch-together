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
  callParticipantIds,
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
  callParticipantIds: Set<string>;
  presenceState: PresenceState;
  canRemoveMembers: boolean;
  onMemberRemoved(memberId: string): void;
}) {
  const presentMembers = presenceState === 'ready'
    ? members.filter(member => liveRoomMemberIds.has(member.userId.toLowerCase()))
    : [];
  const liveCount = presentMembers.length;
  const orderedMembers = presenceState === 'ready'
    ? [...presentMembers, ...members.filter(member => !liveRoomMemberIds.has(member.userId.toLowerCase()))]
    : members;
  return (
    <section className="room-members room-people" aria-labelledby="room-people-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-people-title">People</h3>
          <p>
            {members.length} room members · {presenceState === 'ready'
              ? liveCount + ' here now'
              : presenceState === 'unavailable'
                ? 'Live presence unavailable'
                : 'Checking who is here…'}
          </p>
        </div>
        <span className="member-count" aria-label={presenceState === 'ready' ? `${liveCount} here now` : 'Presence unavailable'}>
          {presenceState === 'ready' ? liveCount : '–'}
        </span>
      </div>
      {presenceState !== 'ready' ? (
        <p role="status">{presenceState === 'unavailable' ? 'Live presence is unavailable. Try again shortly.' : 'Checking who is here…'}</p>
      ) : null}
      <RoomMemberList
        roomId={roomId}
        ownerId={ownerId}
        members={orderedMembers}
        liveRoomMemberIds={liveRoomMemberIds}
        canRemoveMembers={canRemoveMembers}
        canBanMembers={false}
        memberPresence={memberPresence}
        memberStatusText={memberStatusText}
        hiddenPresenceMembers={hiddenPresenceMembers}
        callParticipantIds={callParticipantIds}
        presenceState={presenceState}
        onMemberRemoved={onMemberRemoved}
        onMemberBanned={() => {}}
      />
    </section>
  );
}
