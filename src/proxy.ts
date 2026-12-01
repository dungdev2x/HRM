import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

/** Cac duong dan khong can dang nhap */
const PUBLIC_PATHS = [
  '/login',
  '/forgot-password',
  '/reset-password',
  '/api/auth/login',
  '/api/auth/2fa/verify',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  // Bo lap lich noi bo (xac thuc bang token trong route)
  '/api/system/jobs/tick',
  // PWA: manifest, icon, service worker, trang offline (trinh duyet tai khong kem cookie)
  '/manifest.webmanifest',
  '/sw.js',
  '/offline',
  '/icon',
  '/apple-icon',
  '/pwa-icon',
];

/**
 * Proxy (truoc day la middleware) chan truy cap khi chua dang nhap.
 * Kiem tra quyen chi tiet duoc thuc hien trong tung page / route handler.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  const user = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (user) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.searchParams.set('next', pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|uploads/).*)'],
};
