'use client';

export function RoomQueueSearchControl({ query, count, total, onChange }: {
  query: string;
  count: number;
  total: number;
  onChange(value: string): void;
}) {
  return (
    <div className="queue-search-control">
      <label className="field-label">
        Search queued videos
        <input type="search" value={query} maxLength={120} placeholder="Title or source URL"
          onChange={(event) => onChange(event.currentTarget.value)} />
      </label>
      {query ? <button type="button" className="button-secondary" onClick={() => onChange('')}>Clear search</button> : null}
      {query.trim() ? <p role="status">{count} of {total} videos shown.</p> : null}
    </div>
  );
}
