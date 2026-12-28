import type { NextRequest } from 'next/server';
import { proxyAccountExport } from '../account-export-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAccountExport(request, 10);
}
