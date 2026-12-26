import type { NextRequest } from 'next/server';
import { proxyAdminUsers } from '../../admin-users-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ userId: string }> };

export async function POST(request: NextRequest, context: Context) {
  const { userId } = await context.params;
  return proxyAdminUsers(request, userId);
}
