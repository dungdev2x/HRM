import 'server-only';
import type { NextResponse } from 'next/server';
import { getSecurityPolicy } from '@/services/security.service';
import type { SessionUser } from '@/types';
import { PENDING_2FA_COOKIE, PENDING_2FA_SECONDS, SESSION_COOKIE, sessionMaxAgeSeconds, signPending2fa, signSession } from './session';

const base = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

/** Cap cookie phien (thoi gian song theo cau hinh security.session_hours) */
export async function setSessionCookie<T>(res: NextResponse<T>, user: SessionUser, sessionVersion: number): Promise<void> {
  const hours = (await getSecurityPolicy()).sessionHours;
  res.cookies.set(SESSION_COOKIE, await signSession(user, sessionVersion, hours), { ...base, maxAge: sessionMaxAgeSeconds(hours) });
  res.cookies.set(PENDING_2FA_COOKIE, '', { ...base, maxAge: 0 });
}

export function clearSessionCookie<T>(res: NextResponse<T>): void {
  res.cookies.set(SESSION_COOKIE, '', { ...base, maxAge: 0 });
}

export async function setPending2faCookie<T>(res: NextResponse<T>, userId: number): Promise<void> {
  res.cookies.set(PENDING_2FA_COOKIE, await signPending2fa(userId), { ...base, maxAge: PENDING_2FA_SECONDS });
}

export function clearPending2faCookie<T>(res: NextResponse<T>): void {
  res.cookies.set(PENDING_2FA_COOKIE, '', { ...base, maxAge: 0 });
}
