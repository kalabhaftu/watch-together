import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type HealthSnapshot = {
  api: 'online' | 'offline';
  database: 'ready' | 'unavailable' | 'unknown';
  checkedAt: string;
};

function response(snapshot: HealthSnapshot) {
  return NextResponse.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
}

async function checkHealth(base: URL, path: '/health/live' | '/health/ready') {
  try {
    const endpoint = new URL(path, base);
    const result = await fetch(endpoint, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    if (!result.ok) return false;

    const body: unknown = await result.json();
    return typeof body === 'object' && body !== null && 'status' in body && body.status === 'ok';
  } catch {
    // Keep internal hostnames and fetch errors on the server.
    return false;
  }
}

export async function GET() {
  const checkedAt = new Date().toISOString();
  const configuredBase = process.env.API_URL || 'http://127.0.0.1:3001';

  try {
    const base = new URL(configuredBase);
    if (base.protocol !== 'http:' && base.protocol !== 'https:') {
      return response({ api: 'offline', database: 'unknown', checkedAt });
    }

    const apiIsOnline = await checkHealth(base, '/health/live');
    if (!apiIsOnline) {
      return response({ api: 'offline', database: 'unknown', checkedAt });
    }

    const databaseIsReady = await checkHealth(base, '/health/ready');
    return response({
      api: 'online',
      database: databaseIsReady ? 'ready' : 'unavailable',
      checkedAt,
    });
  } catch {
    return response({ api: 'offline', database: 'unknown', checkedAt });
  }
}
