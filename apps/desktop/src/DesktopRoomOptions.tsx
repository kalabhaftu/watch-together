import { DesktopRoomSettings } from './DesktopRoomSettings';
import { DesktopRoomTitleColor } from './DesktopRoomTitleColor';
import type { DesktopRoomTitleColorState } from './useDesktopRoomTitleColor';
import { DesktopRoomPermissionSettings } from './DesktopRoomPermissionSettings';
import { DesktopRoomAccess } from './DesktopRoomAccess';
import { DesktopRoomCapacity } from './DesktopRoomCapacity';
import { DesktopRoomPassword } from './DesktopRoomPassword';
import { DesktopRoomOwnershipTransfer } from './DesktopRoomOwnershipTransfer';
import { DesktopRoomInviteCreation } from './DesktopRoomInviteCreation';
import { DesktopRoomInviteManagement } from './DesktopRoomInviteManagement';
import { useDesktopRoomInviteManagement } from './useDesktopRoomInviteManagement';

import { DesktopRoomBansPanel } from './DesktopRoomBansPanel';
import { DesktopRoomMessageReportsPanel } from './DesktopRoomMessageReportsPanel';
import type { DesktopRoomsProps } from './DesktopRooms';
import type { RoomDetail } from './desktop-contracts';

export function DesktopRoomOptions({
  selectedRoom, action, userId, onSetRoomLocked, onSetRoomCapacity, onSetRoomPassword,
  onTransferRoomOwnership, createdInvite, copyState, onCreateInvite, onCopyInvite,
  onInviteRevoked, onRoomMetadataSaved, titleColor,
}: DesktopRoomsProps & { selectedRoom: RoomDetail; titleColor: DesktopRoomTitleColorState }) {
  const inviteManagement = useDesktopRoomInviteManagement(selectedRoom.id, selectedRoom.role === 'owner');
  return (
          <div className="room-options-stack">
            <DesktopRoomAccess
              room={selectedRoom}
              pending={action === 'lock-room'}
              onSetLocked={onSetRoomLocked}
            />
            {selectedRoom.role === 'owner' && (
              <DesktopRoomCapacity
                room={selectedRoom}
                saving={action === 'update-room-capacity'}
                onSave={onSetRoomCapacity}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomPassword
                key={`password-${selectedRoom.id}`}
                room={selectedRoom}
                disabled={action !== null}
                onSave={onSetRoomPassword}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomOwnershipTransfer
                key={selectedRoom.id}
                room={selectedRoom}
                userId={userId}
                pending={action === 'transfer-room-ownership'}
                disabled={action !== null}
                onTransfer={onTransferRoomOwnership}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomInviteCreation
                room={selectedRoom}
                action={action}
                disabled={action !== null || inviteManagement.refreshing || inviteManagement.revokingId !== null}
                createdInvite={createdInvite}
                copyState={copyState}
                onCreateInvite={onCreateInvite}
                onCopyInvite={onCopyInvite}
              />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomInviteManagement
                key={selectedRoom.id}
                invites={inviteManagement.invites}
                refreshing={inviteManagement.refreshing}
                revokingId={inviteManagement.revokingId}
                error={inviteManagement.error}
                notice={inviteManagement.notice}
                disabled={action !== null}
                onRefresh={() => void inviteManagement.refresh()}
                onRevoke={inviteManagement.revoke}
                onInviteRevoked={onInviteRevoked}
              />
            )}
            {selectedRoom.role === 'owner' && <DesktopRoomBansPanel key={`bans-${selectedRoom.id}`} roomId={selectedRoom.id} />}
            <DesktopRoomMessageReportsPanel roomId={selectedRoom.id} isOwner={selectedRoom.role === 'owner'} />
            {selectedRoom.role === 'owner' && <DesktopRoomPermissionSettings key={`permissions-${selectedRoom.id}`} roomId={selectedRoom.id} />}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomTitleColor state={titleColor} />
            )}
            {selectedRoom.role === 'owner' && (
              <DesktopRoomSettings
                key={selectedRoom.id}
                room={selectedRoom}
                onSaved={onRoomMetadataSaved}
              />
            )}
          </div>
  );
}
