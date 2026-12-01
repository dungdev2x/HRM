import type { NextRequest } from 'next/server';
import { renderAppIcon } from '@/lib/pwa-icon';

const ALLOWED = new Set([72, 96, 128, 144, 192, 256, 384, 512]);

/** GET /pwa-icon/192 (?maskable=1) -> PNG icon cho manifest */
export async function GET(req: NextRequest, ctx: { params: Promise<{ size: string }> }): Promise<Response> {
  const { size } = await ctx.params;
  const n = Number(size);
  if (!ALLOWED.has(n)) return new Response('Kích thước không hỗ trợ', { status: 404 });
  const res = renderAppIcon(n, req.nextUrl.searchParams.get('maskable') === '1');
  res.headers.set('Cache-Control', 'public, max-age=604800, immutable');
  return res;
}
