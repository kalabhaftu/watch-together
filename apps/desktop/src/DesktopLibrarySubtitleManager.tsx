import { useState } from 'react';
import { DesktopSavedSubtitleEditor } from './DesktopSavedSubtitleEditor';
import { useDesktopLibrarySubtitles } from './useDesktopLibrarySubtitles';

type Props = { assetId: string; accountId: string; onChanged(): void };

export function DesktopLibrarySubtitleManager(props: Props) {
  const [started, setStarted] = useState(false);
  return <details className="desktop-library-subtitles" onToggle={(event) => {
    if (event.currentTarget.open) setStarted(true);
  }}>
    <summary>Manage saved subtitles</summary>
    {started && <SubtitleManagerContent {...props} />}
  </details>;
}

function SubtitleManagerContent({ assetId, accountId, onChanged }: Props) {
  const subtitles = useDesktopLibrarySubtitles(assetId, accountId, onChanged);
  return <DesktopSavedSubtitleEditor subtitles={subtitles} />;
}
