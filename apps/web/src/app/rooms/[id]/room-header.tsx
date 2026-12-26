'use client';

import Link from 'next/link';
import { ArrowLeft01Icon, Message01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { CommandPalette } from '../../ui/command-palette/command-palette';
import { NetworkStatusIndicator } from '../../ui/network-status-indicator';
import { ViewerLink } from '../../viewer';
import { readableRoomTitleColor } from './room-title-color-display';

type RoomHeaderRoom = {
  name: string;
  memberCount: number;
  maxMembers: number;
  role: string;
};

export function RoomHeader({ roomId, room, titleColor = null }: { roomId: string; room: RoomHeaderRoom | null; titleColor?: string | null }) {
  return (
    <header className="room-header">
      <Link className="room-back" href="/rooms" aria-label="All rooms" title="All rooms">
        <HugeiconsIcon icon={ArrowLeft01Icon} size={21} aria-hidden />
      </Link>
      <div className="room-header-title">
        <h2 title={room?.name} style={{ color: readableRoomTitleColor(titleColor) }}>{room?.name ?? 'Room'}</h2>
        {room ? (
          <p className="room-header-meta">
            {room.memberCount} / {room.maxMembers} {room.memberCount === 1 ? 'member' : 'members'} ·{' '}
            {room.role}
          </p>
        ) : null}
      </div>
      {room ? (
        <a
          className="room-header-chat"
          href="#room-conversation"
          aria-label="Jump to chat"
          title="Jump to chat"
          onClick={() => window.dispatchEvent(new CustomEvent('watch:open-room-chat', { detail: roomId }))}
        >
          <HugeiconsIcon icon={Message01Icon} size={18} aria-hidden />
          <span>Chat</span>
        </a>
      ) : null}
      <div className="room-header-actions">
        <CommandPalette variant="icon" />
        <NetworkStatusIndicator />
        <ViewerLink />
      </div>
    </header>
  );
}
