export type SubtitleDestination = { kind: 'library'; assetId: string } | { kind: 'queue'; roomId: string; itemId: string };

export function isSubtitleDestinationId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}
