export type NetworkQualitySnapshot =
  | { state: 'checking' }
  | { state: 'unsupported'; online: boolean }
  | {
      state: 'available';
      online: boolean;
      effectiveType: string | null;
      downlinkMbps: number | null;
      rttMs: number | null;
      saveData: boolean;
      estimateSource?: 'browser' | 'app-round-trip';
    };
