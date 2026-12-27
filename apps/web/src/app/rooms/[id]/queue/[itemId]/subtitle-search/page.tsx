import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AuthFrame } from '../../../../../auth-frame';
import { SubtitleImportSearch } from '../../../../../../components/subtitle-search/subtitle-import-search';
import { isSubtitleDestinationId } from '../../../../../../lib/subtitle-search/destination';

export const metadata: Metadata = { title: 'Search room subtitles — Watch' };

export default async function QueueSubtitleSearchPage({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params;
  if (!isSubtitleDestinationId(id) || !isSubtitleDestinationId(itemId)) notFound();
  return (
    <AuthFrame title="Search room subtitles" description="Find a single-part subtitle to save to this queue item.">
      <SubtitleImportSearch key={`${id}:${itemId}`} destination={{ kind: 'queue', roomId: id, itemId }} />
      <Link className="button-secondary" href={`/rooms/${encodeURIComponent(id)}`}>Back to room</Link>
    </AuthFrame>
  );
}
