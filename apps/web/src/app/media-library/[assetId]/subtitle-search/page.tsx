import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AuthFrame } from '../../../auth-frame';
import { SubtitleImportSearch } from '../../../../components/subtitle-search/subtitle-import-search';
import { isSubtitleDestinationId } from '../../../../lib/subtitle-search/destination';

export const metadata: Metadata = { title: 'Search subtitles — Watch' };

export default async function LibrarySubtitleSearchPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  if (!isSubtitleDestinationId(assetId)) notFound();
  return (
    <AuthFrame title="Search subtitles" description="Find a single-part subtitle to save to this private media item.">
      <SubtitleImportSearch key={assetId} destination={{ kind: 'library', assetId }} />
      <Link className="button-secondary" href="/media-library">Back to media library</Link>
    </AuthFrame>
  );
}
