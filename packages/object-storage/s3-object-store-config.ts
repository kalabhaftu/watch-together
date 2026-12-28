export type S3ObjectStoreConfig = {
  endpoint: URL;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
};

export function s3ObjectStoreConfig(env: NodeJS.ProcessEnv): S3ObjectStoreConfig | null {
  const driver = env.OBJECT_STORAGE_DRIVER?.trim() || 'local';
  if (driver === 'local') return null;
  if (driver !== 's3') throw new Error('OBJECT_STORAGE_DRIVER must be local or s3.');
  const bucket = env.S3_BUCKET?.trim() ?? '';
  const region = env.S3_REGION?.trim() || 'us-east-1';
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim() ?? '';
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || bucket.includes('..') ||
    !/^[a-z0-9-]{1,64}$/.test(region) || !accessKeyId || !secretAccessKey) {
    throw new Error('S3 storage requires a valid bucket, region and server-only credentials.');
  }
  let endpoint: URL;
  try { endpoint = new URL(env.S3_ENDPOINT?.trim() || `https://s3.${region}.amazonaws.com`); }
  catch { throw new Error('S3_ENDPOINT must be a valid origin.'); }
  const localHttp = env.NODE_ENV !== 'production' && endpoint.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname);
  if ((endpoint.protocol !== 'https:' && !localHttp) || endpoint.username || endpoint.password ||
    endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw new Error('S3_ENDPOINT must be an HTTPS origin, or loopback HTTP in development.');
  }
  return { endpoint, bucket, region, accessKeyId, secretAccessKey, sessionToken: env.S3_SESSION_TOKEN?.trim() || undefined };
}
