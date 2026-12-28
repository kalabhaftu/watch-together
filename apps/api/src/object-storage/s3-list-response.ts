export type S3ListedObject = { key: string; size: number; modifiedAt: Date };

function element(xml: string, name: string): string | null {
  const match = new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml);
  return match ? match[1]!.replace(/&(amp|lt|gt|quot|apos);/g, (_, entity: string) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[entity] ?? '') : null;
}

export function readS3ListResponse(xml: string): { objects: S3ListedObject[]; next: string | null } {
  if (!xml.includes('<ListBucketResult') || !xml.includes('</ListBucketResult>')) throw new Error('S3_LIST_INVALID');
  const objects: S3ListedObject[] = [];
  for (const match of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = element(match[1]!, 'Key');
    const sizeText = element(match[1]!, 'Size');
    const modified = element(match[1]!, 'LastModified');
    if (!key || !sizeText || !/^\d+$/.test(sizeText) || !modified) throw new Error('S3_LIST_INVALID');
    const size = Number(sizeText);
    const modifiedAt = new Date(modified);
    if (!Number.isSafeInteger(size) || !Number.isFinite(modifiedAt.getTime())) throw new Error('S3_LIST_INVALID');
    objects.push({ key: decodeURIComponent(key), size, modifiedAt });
  }
  const truncated = element(xml, 'IsTruncated');
  const next = element(xml, 'NextContinuationToken');
  if ((truncated !== 'true' && truncated !== 'false') || (truncated === 'true' && !next)) throw new Error('S3_LIST_INVALID');
  return { objects, next: truncated === 'true' ? next : null };
}
