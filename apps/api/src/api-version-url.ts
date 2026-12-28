import { API_VERSION_PREFIX } from '../../../packages/contracts/api-version.js';
export { API_VERSION_PREFIX };

/** Keep existing clients working while exposing a stable versioned HTTP boundary. */
export function rewriteVersionedApiUrl(rawUrl: string): string {
  if (rawUrl !== API_VERSION_PREFIX && !rawUrl.startsWith(API_VERSION_PREFIX + '/') &&
      !rawUrl.startsWith(API_VERSION_PREFIX + '?')) return rawUrl;

  const remainder = rawUrl.slice(API_VERSION_PREFIX.length);
  const path = remainder.split('?', 1)[0] || '/';
  const firstSegment = path.split('/')[1];
  // Internal service routes remain reachable only at their existing unversioned
  // boundary. Reject encoded or ambiguous first segments before rewriting.
  if (firstSegment && (firstSegment === 'internal' ||
      !/^(?:[a-z][a-z0-9-]*|openapi\.json)$/.test(firstSegment))) return rawUrl;
  if (path.includes('\\') || /%(?:2f|5c|2e|25)/i.test(path) ||
      path.split('/').slice(1).some((segment) => segment === '.' || segment === '..' || (segment === '' && path !== '/'))) return rawUrl;
  return remainder.startsWith('/') ? remainder : '/' + remainder;
}
