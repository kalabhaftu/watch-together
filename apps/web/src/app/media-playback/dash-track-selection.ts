import type shaka from 'shaka-player';

export type DashQualityLevel = { id: number; label: string };
export type DashAudioTrack = { id: number; label: string };
export type DashTrackChoices = {
  qualityLevels: DashQualityLevel[];
  selectedQualityId: number | null;
  audioTracks: DashAudioTrack[];
  selectedAudioId: number | null;
};

export const EMPTY_DASH_TRACK_CHOICES: DashTrackChoices = {
  qualityLevels: [], selectedQualityId: null, audioTracks: [], selectedAudioId: null,
};

function videoKey(track: shaka.extern.VideoTrack): string {
  return JSON.stringify([track.width, track.height, track.frameRate, track.bandwidth,
    track.mimeType, track.pixelAspectRatio, track.hdr, track.colorGamut, track.videoLayout, track.label, [...track.roles].sort()]);
}

function audioKey(track: shaka.extern.AudioTrack): string {
  return JSON.stringify([track.language, track.originalLanguage, track.label, [...track.roles].sort(),
    track.channelsCount, track.audioSamplingRate, track.mimeType, track.spatialAudio,
    track.accessibilityPurpose]);
}

function cleanLabel(value: string | null): string {
  return (value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
}

function videoLabel(track: shaka.extern.VideoTrack): string {
  const resolution = track.height ? `${track.height}p` : cleanLabel(track.label) || 'Video';
  const bitrate = Number.isFinite(track.bandwidth) && track.bandwidth > 0 ? `${Math.round(track.bandwidth / 1_000)} kbps` : '';
  return [resolution, bitrate, cleanLabel(track.mimeType)].filter(Boolean).join(' · ');
}

function audioLabel(track: shaka.extern.AudioTrack): string {
  return [cleanLabel(track.label) || cleanLabel(track.language) || 'Audio',
    ...track.roles.slice(0, 3).map(cleanLabel), track.channelsCount ? `${track.channelsCount} channels` : '',
    cleanLabel(track.mimeType)].filter(Boolean).join(' · ');
}

/** IDs belong to this loaded player. Resolve every selection against its current tracks. */
export class DashTrackSelection {
  private nextId = 0;
  private videoIds = new Map<string, number>();
  private audioIds = new Map<string, number>();
  private manualQualityId: number | null = null;
  private automaticMaxHeight = Infinity;
  private readonly events = ['trackschanged', 'audiotrackschanged', 'audiotrackchanged', 'adaptation', 'variantchanged'];
  private readonly refreshListener = () => this.refresh();

  constructor(private readonly player: shaka.Player, private readonly publish: (choices: DashTrackChoices) => void) {}

  start() {
    for (const event of this.events) this.player.addEventListener(event, this.refreshListener);
    this.refresh();
  }

  dispose() {
    for (const event of this.events) this.player.removeEventListener(event, this.refreshListener);
  }

  setAutomaticMaxHeight(maxHeight: number) {
    this.automaticMaxHeight = maxHeight;
    this.player.configure('abr.restrictions.maxHeight', maxHeight);
  }

  private refresh() {
    const videos = this.player.getVideoTracks();
    const audios = this.player.getAudioTracks();
    const videoIds = new Map<string, number>();
    const audioIds = new Map<string, number>();
    const qualityLevels: DashQualityLevel[] = [];
    const audioTracks: DashAudioTrack[] = [];
    let selectedAudioId: number | null = null;
    for (const track of [...videos].sort((a, b) => (a.height ?? 0) - (b.height ?? 0) || a.bandwidth - b.bandwidth)) {
      const key = videoKey(track);
      if (videoIds.has(key)) continue;
      const id = this.videoIds.get(key) ?? this.nextId++;
      videoIds.set(key, id);
      qualityLevels.push({ id, label: videoLabel(track) });
    }
    for (const track of audios) {
      const key = audioKey(track);
      if (audioIds.has(key)) continue;
      const id = this.audioIds.get(key) ?? this.nextId++;
      audioIds.set(key, id);
      audioTracks.push({ id, label: audioLabel(track) });
      if (track.active) selectedAudioId = id;
    }
    this.videoIds = videoIds;
    this.audioIds = audioIds;
    if (this.manualQualityId !== null && !qualityLevels.some((level) => level.id === this.manualQualityId)) {
      this.manualQualityId = null;
      this.player.configure('abr.enabled', true);
    }
    this.publish({ qualityLevels, selectedQualityId: this.manualQualityId, audioTracks, selectedAudioId });
  }

  selectQuality(id: number | null) {
    if (id === null) {
      this.player.configure('abr.restrictions.maxHeight', this.automaticMaxHeight);
      if (this.player.configure('abr.enabled', true)) this.manualQualityId = null;
      this.refresh();
      return;
    }
    const key = [...this.videoIds].find((entry) => entry[1] === id)?.[0];
    const track = key === undefined ? undefined : this.player.getVideoTracks().find((item) => videoKey(item) === key);
    if (!track) { this.refresh(); return; }
    const wasAutomatic = this.player.getConfiguration().abr.enabled;
    if (!this.player.configure('abr.enabled', false)) return;
    try {
      // Video selection uses tracks compatible with the current audio language and role.
      this.player.selectVideoTrack(track);
      this.manualQualityId = id;
    } catch { this.player.configure('abr.enabled', wasAutomatic); }
    this.refresh();
  }

  selectAudio(id: number) {
    const key = [...this.audioIds].find((entry) => entry[1] === id)?.[0];
    const track = key === undefined ? undefined : this.player.getAudioTracks().find((item) => audioKey(item) === key);
    if (track) {
      try { this.player.selectAudioTrack(track); } catch { /* The track may have been removed. */ }
    }
    this.refresh();
  }
}
