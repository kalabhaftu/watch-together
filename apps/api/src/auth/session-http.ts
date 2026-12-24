import { ForbiddenException } from '@nestjs/common';

export type SessionRequest = {
  headers: {
    cookie?: string | string[];
    origin?: string | string[];
    'sec-fetch-site'?: string | string[];
  };
};

export function sessionFromCookieHeader(cookieHeader: string | string[] | undefined, name: string): string | null {
  const header = typeof cookieHeader === 'string' ? cookieHeader : undefined;
  if (!header) return null;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim() || null;
  }
  return null;
}

export function assertAllowedBrowserOrigin(request: SessionRequest): void {
  const originHeader = request.headers.origin;
  const fetchSiteHeader = request.headers['sec-fetch-site'];
  if (Array.isArray(originHeader) || Array.isArray(fetchSiteHeader)) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  const origin = originHeader;
  const fetchSite = fetchSiteHeader;
  if (origin === undefined) {
    if (fetchSite === 'cross-site') throw new ForbiddenException('Cross-site requests are not allowed.');
    return;
  }

  const allowedOrigins = new Set<string>();
  const production = process.env.NODE_ENV === 'production';
  const configuredOrigins = [
    process.env.WEB_ORIGIN || (production ? '' : 'http://localhost:3000'),
    process.env.WEB_URL ?? '',
  ];
  for (const configured of configuredOrigins) {
    if (!configured) continue;
    try {
      const parsed = new URL(configured);
      const secureInProduction = !production || parsed.protocol === 'https:';
      if (
        ['http:', 'https:'].includes(parsed.protocol) &&
        secureInProduction &&
        !parsed.username &&
        !parsed.password
      ) {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Invalid configuration fails closed for browser requests.
    }
  }
  if (process.env.NODE_ENV === 'development') {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
    allowedOrigins.add('http://localhost:3400');
    allowedOrigins.add('http://127.0.0.1:3400');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  if (!allowedOrigins.has(parsedOrigin.origin) || origin !== parsedOrigin.origin || fetchSite === 'cross-site') {
    throw new ForbiddenException('Request origin is not allowed.');
  }
}
