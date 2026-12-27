import type { ReactNode } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons';

export function PlayerBrowseHeader({ title, onBack, search }: {
  title: string;
  onBack(): void;
  search?: ReactNode;
}) {
  return <div className="player-browse-header">
    <button type="button" className="player-browse-back" onClick={onBack} aria-label="Back to player">
      <HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden />
      <span>Player</span>
    </button>
    <h3>{title}</h3>
    {search && <div className="player-browse-search">{search}</div>}
  </div>;
}
