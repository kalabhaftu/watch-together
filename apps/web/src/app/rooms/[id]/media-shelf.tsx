'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { FolderVideoIcon, ComputerVideoIcon, PlayListIcon, Link01Icon } from '@hugeicons/core-free-icons';

export type SourceTab = 'queue' | 'file' | 'library';

export function MediaShelf({
  owner,
  count,
  active,
  onChange,
  queue,
  library,
  file,
}: {
  owner: boolean;
  count: number;
  active: SourceTab | null;
  onChange(tab: SourceTab | null): void;
  queue: ReactNode;
  library: ReactNode;
  file: ReactNode;
}) {
  const panelId = useId();
  const queuePanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active === 'queue' && owner) queuePanel.current?.querySelector('input')?.focus();
  }, [active, owner]);

  const tabs = [
    ['queue', owner ? Link01Icon : PlayListIcon, owner ? 'Link & queue' : 'Queue'],
    ['file', ComputerVideoIcon, 'Local file'],
    ['library', FolderVideoIcon, 'My library'],
  ] as const;
  return (
    <div className="media-shelf">
      <div className="source-tabs" role="group" aria-label="Media sources">
        {tabs.map(([id, icon, label]) =>
          id === 'library' && !owner ? null : (
            <button
              key={id}
              type="button"
              aria-expanded={active === id}
              aria-controls={panelId + '-' + id}
              onClick={() => onChange(active === id ? null : id)}
            >
              <HugeiconsIcon icon={icon} size={18} aria-hidden />
              {label}
              {id === 'queue' && count > 0 && <span>{count}</span>}
            </button>
          ),
        )}
      </div>
      <div id={panelId + '-queue'} hidden={active !== 'queue'} ref={queuePanel}>
        {queue}
      </div>
      <div id={panelId + '-file'} hidden={active !== 'file'}>
        {file}
      </div>
      {owner && (
        <div id={panelId + '-library'} hidden={active !== 'library'}>
          {library}
        </div>
      )}
    </div>
  );
}
