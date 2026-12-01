import { jwtVerify, SignJWT } from 'jose';
import type { Role, SessionUser } from '@/types';

/**
 * Ky / xac thuc JWT phien dang nhap.
 * File nay KHONG import 'server-only' vi duoc dung trong proxy.ts.
 */
export const SESSION_COOKIE = 'hrm_session';
/** Cookie tam sau buoc mat khau, cho nhap ma 2FA (5 phut) */
export const PENDING_2FA_COOKIE = 'hrm_2fa_pending';
export const PENDING_2FA_SECONDS = 300;

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('AUTH_SECRET chua duoc cau hinh hoac qua ngan (toi thieu 32 ky tu)');
  }
  return new TextEncoder().encode(secret);
}

/** Thoi gian song mac dinh (gio) khi khong truyen tu cau hinh he thong */
export function sessionMaxAgeSeconds(hours?: number): number {
  return (hours && hours > 0 ? hours : Number(process.env.AUTH_SESSION_HOURS ?? 12)) * 3600;
}

/**
 * @param sessionVersion users.session_version tai thoi diem dang nhap (doi -> phien cu het hieu luc)
 * @param hours thoi gian song (lay tu cau hinh security.session_hours)
 */
export async function signSession(user: SessionUser, sessionVersion = 1, hours?: number): Promise<string> {
  return new SignJWT({
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    role_name: user.role_name,
    employee_id: user.employee_id,
    sv: sessionVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${sessionMaxAgeSeconds(hours)}s`)
    .sign(getSecret());
}

export interface SessionClaims {
  user: SessionUser;
  /** Phien ban phien (token cu khong co -> 1) */
  sessionVersion: number;
}

export async function verifySessionClaims(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.purpose) return null; // token tam (2FA) khong phai phien
    return {
      user: {
        id: Number(payload.sub),
        email: String(payload.email),
        full_name: String(payload.full_name),
        role: payload.role as Role,
        role_name: typeof payload.role_name === 'string' ? payload.role_name : String(payload.role),
        employee_id: payload.employee_id == null ? null : Number(payload.employee_id),
      },
      sessionVersion: typeof payload.sv === 'number' ? payload.sv : 1,
    };
  } catch {
    return null;
  }
}

/** Chi kiem tra chu ky / han (dung trong proxy, khong truy cap DB) */
export async function verifySession(token: string | undefined): Promise<SessionUser | null> {
  return (await verifySessionClaims(token))?.user ?? null;
}

/** Token tam sau khi qua buoc mat khau, cho buoc 2FA */
export async function signPending2fa(userId: number): Promise<string> {
  return new SignJWT({ purpose: '2fa' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${PENDING_2FA_SECONDS}s`)
    .sign(getSecret());
}

export async function verifyPending2fa(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload.purpose === '2fa' ? Number(payload.sub) : null;
  } catch {
    return null;
  }
}
