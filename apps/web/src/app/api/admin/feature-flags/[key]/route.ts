import type { NextRequest } from 'next/server';
import { proxyAdminFeatureFlags } from '../admin-feature-flags-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ key: string }> };

export async function PUT(request: NextRequest, context: Context) {
  const { key } = await context.params;
  return proxyAdminFeatureFlags(request, key);
}
