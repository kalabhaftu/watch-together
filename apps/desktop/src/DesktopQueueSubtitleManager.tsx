import { useState } from 'react';
import { DesktopSavedSubtitleEditor } from './DesktopSavedSubtitleEditor';
import { useDesktopSavedSubtitles } from './useDesktopSavedSubtitles';

type Props = { roomId: string; itemId: string; accountId: string; onChanged(): void };

export function DesktopQueueSubtitleManager(props: Props) {
  const [started, setStarted] = useState(false);
  return <details className="desktop-library-subtitles" onToggle={(event) => {
    if (event.currentTarget.open) setStarted(true);
  }}>
    <summary>Manage room subtitles</summary>
    {started && <QueueSubtitleManagerContent {...props} />}
  </details>;
}

function QueueSubtitleManagerContent({ roomId, itemId, accountId, onChanged }: Props) {
  const subtitles = useDesktopSavedSubtitles(itemId, accountId, onChanged, roomId);
  return <DesktopSavedSubtitleEditor subtitles={subtitles} />;
}
