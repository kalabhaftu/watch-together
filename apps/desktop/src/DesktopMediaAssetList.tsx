import { useState } from 'react';
import type { MediaAsset } from './desktop-media-library-contracts';
import { formatMediaBytes, formatMediaDate } from './desktop-media-library-format';

type DesktopMediaAssetListProps = {
  items: MediaAsset[];
  busyActionId: string | null;
  onDelete: (item: MediaAsset) => void;
};

export function DesktopMediaAssetList({ items, busyActionId, onDelete }: DesktopMediaAssetListProps) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const filteredItems = query
    ? items.filter((item) => item.fileName.toLowerCase().includes(query))
    : items;

  return (
    <section className="desktop-media-library-assets" aria-label="Stored videos">
      <div className="desktop-media-library-search">
        <label>
          <span>Search stored videos</span>
          <input
            type="search"
            value={search}
            maxLength={180}
            autoComplete="off"
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </label>
        {search ? (
          <button className="text-button" type="button" onClick={() => setSearch('')}>
            Clear search
          </button>
        ) : null}
      </div>
      {filteredItems.length === 0 ? (
        <p className="desktop-media-library-empty" role="status">No stored videos match that name.</p>
      ) : (
        <ul className="desktop-media-library-list">
          {filteredItems.map((item) => (
            <li className="desktop-media-library-item" key={item.id}>
              <div className="desktop-media-library-file-icon" aria-hidden="true">▶</div>
              <div className="desktop-media-library-file-copy">
                <strong title={item.fileName}>{item.fileName}</strong>
                <span>{formatMediaBytes(item.fileSizeBytes)} · Added {formatMediaDate(item.createdAt)}</span>
              </div>
              <button
                className="text-button desktop-media-library-delete"
                type="button"
                onClick={() => onDelete(item)}
                disabled={busyActionId !== null}
              >
                {busyActionId === `asset:${item.id}` ? 'Deleting…' : 'Delete'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
