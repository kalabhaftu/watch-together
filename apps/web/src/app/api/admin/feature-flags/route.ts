import type { NextRequest } from 'next/server';
import { proxyAdminFeatureFlags } from './admin-feature-flags-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAdminFeatureFlags(request);
}
