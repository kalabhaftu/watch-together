'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { RoomMediaCatalog } from './room-media-catalog';
import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';
import type { RoomStreamingService } from './room-streaming-guide';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  ComputerVideoIcon,
  FolderVideoIcon,
  Link01Icon,
  PlayListIcon,
  PlusSignIcon,
  GameController01Icon,
} from '@hugeicons/core-free-icons';

export type SourceTab = 'browse' | 'link' | 'queue' | 'file' | 'library';

export function MediaShelf({
  owner,
  count,
  active,
  onChange,
  onOpenDirectory,
  onAddMedia,
  onAddToQueue,
  onOpenYouTube,
  onOpenCallMedia,
  onOpenBrowser,
  onOpenActivity,
  onOpenService,
  queueMode,
  queue,
  library,
  file,
  message,
}: {
  owner: boolean;
  count: number;
  active: SourceTab | null;
  onChange(tab: SourceTab | null): void;
  onOpenDirectory(provider: 'Internet Archive' | 'IPTV'): void;
  onAddMedia(): void;
  onAddToQueue(): void;
  onOpenYouTube(): void;
  onOpenCallMedia(): void;
  onOpenBrowser(): void;
  onOpenActivity(kind?: RoomActivityKind): void;
  onOpenService(service: RoomStreamingService): void;
  queueMode: boolean;
  queue: ReactNode;
  library: ReactNode;
  file: ReactNode;
  message: string;
}) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeWhenInactive = active === null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (closeWhenInactive) {
      if (dialog.open) dialog.close();
    } else if (!dialog.open) {
      dialog.showModal();
      closeRef.current?.focus();
    }
  }, [closeWhenInactive]);

  const sources = [
    ...(owner ? [{ id: 'link' as const, icon: Link01Icon, label: 'Video link' }] : []),
    { id: 'file' as const, icon: ComputerVideoIcon, label: 'Local file' },
    ...(owner ? [{ id: 'library' as const, icon: FolderVideoIcon, label: 'My library' }] : []),
  ];
  const sourceOpen = active !== 'queue';
  return (
    <div className="media-shelf">
      <div className="source-tabs" role="group" aria-label="Media">
        <button type="button" aria-haspopup="dialog" onClick={() => (owner ? onAddMedia() : onChange('file'))}>
          <HugeiconsIcon icon={owner ? PlusSignIcon : ComputerVideoIcon} size={18} aria-hidden />
          {owner ? 'Add media' : 'Local file'}
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => onChange('queue')}>
          <HugeiconsIcon icon={PlayListIcon} size={18} aria-hidden />
          Queue {count > 0 && <span>{count}</span>}
        </button>
        {!owner && <button type="button" aria-haspopup="dialog" onClick={() => onChange('browse')}>
          <HugeiconsIcon icon={GameController01Icon} size={18} aria-hidden /> Activities
        </button>}
      </div>
      <dialog className="media-dialog" data-view={active ?? undefined} ref={dialogRef} aria-labelledby={headingId} onClose={() => onChange(null)}>
        <header>
          <h2 id={headingId}>
            {active === 'browse' ? 'Media and activities' : sourceOpen ? (owner ? (queueMode ? 'Add to queue' : 'Add media') : 'Local file') : 'Queue'}
          </h2>
          <button type="button" ref={closeRef} aria-label="Close media" onClick={() => onChange(null)}>
            <HugeiconsIcon icon={Cancel01Icon} size={22} aria-hidden />
          </button>
        </header>
        {owner && sourceOpen && active !== 'browse' && (
          <div className="source-tabs" role="group" aria-label="Source">
            <button type="button" onClick={() => onChange('browse')}>Browse</button>
            {sources.map(({ id, icon, label }) => (
              <button key={id} type="button" aria-pressed={active === id} onClick={() => onChange(id)}>
                <HugeiconsIcon icon={icon} size={18} aria-hidden />
                {label}
              </button>
            ))}
          </div>
        )}
        {active === 'browse' && <RoomMediaCatalog onOpenYouTube={onOpenYouTube} onOpenDirectory={onOpenDirectory} owner={owner} onSource={onChange} onClose={() => onChange(null)} onOpenCallMedia={onOpenCallMedia} onOpenBrowser={onOpenBrowser} onOpenActivity={onOpenActivity} onOpenService={onOpenService} />}
        <div hidden={active !== 'queue' && active !== 'link'}>{queue}</div>
        <div hidden={active !== 'file'}>{file}</div>
        {owner && <div hidden={active !== 'library'}>{library}</div>}
        {!!message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
        {owner && active === 'queue' && (
          <button className="button-secondary media-dialog-add" type="button" onClick={onAddToQueue}>
            <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden /> Add media
          </button>
        )}
      </dialog>
    </div>
  );
}
