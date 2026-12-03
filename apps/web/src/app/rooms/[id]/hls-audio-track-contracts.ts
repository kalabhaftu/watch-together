export type HlsAudioTrack = {
  id: number;
  name: string;
  language: string;
  label: string;
};

type HlsAudioTrackMetadata = {
  id: number;
  name: string;
  lang?: string;
};

export function readHlsAudioTracks(tracks: readonly HlsAudioTrackMetadata[]): HlsAudioTrack[] {
  return tracks.map(({ id, name, lang }) => {
    const normalizedName = name.trim();
    const language = lang?.trim() ?? '';
    const label = normalizedName && language && normalizedName.toLowerCase() !== language.toLowerCase()
      ? `${normalizedName} · ${language}`
      : normalizedName || language || `Audio ${id + 1}`;

    return { id, name: normalizedName, language, label };
  });
}
