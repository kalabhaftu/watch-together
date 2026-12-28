import type { RoomQueue } from '../../playback-contracts';

function searchable(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase().trim();
}

export function filterRoomQueue(items: RoomQueue['items'], query: string) {
  const terms = searchable(query).split(/\s+/u).filter(Boolean);
  return items.map((item, index) => ({ item, index })).filter(({ item }) => {
    const text = searchable(`${item.title} ${item.sourceUrl}`);
    return terms.every((term) => text.includes(term));
  });
}
