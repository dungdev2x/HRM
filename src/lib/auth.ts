import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getUserAuthState, mustEnrollTwoFactor } from '@/services/security.service';
import type { SessionUser } from '@/types';
import { ensurePermissionsLoaded } from './permission-cache';
import { can, type Action, type Module } from './permissions';
import { SESSION_COOKIE, verifySessionClaims } from './session';

/** Duong dan trang bat buoc thiet lap 2FA */
export const TWO_FACTOR_SETUP_PATH = '/security/setup-2fa';

/**
 * Lay nguoi dung hien tai tu cookie (Server Component / Route Handler).
 * Ngoai chu ky JWT con kiem tra voi DB (cache 15 giay): tai khoan con hoat dong
 * va session_version khop (de "dang xuat moi thiet bi" / doi mat khau co hieu luc).
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const claims = await verifySessionClaims(store.get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const state = await getUserAuthState(claims.user.id);
  if (!state || !state.is_active || state.session_version !== claims.sessionVersion) return null;
  // Nap bang quyen (co bo nho dem) truoc khi bat ky ham can() nao duoc goi trong request
  await ensurePermissionsLoaded();
  return claims.user;
}

/**
 * Dung trong Server Component (page/layout): bat buoc dang nhap va co quyen.
 * Chuyen huong toi /login neu chua dang nhap, toi trang thiet lap 2FA neu vai tro bat buoc ma chua bat,
 * toi /forbidden neu khong du quyen.
 */
export async function requirePageAccess(module?: Module, action: Action = 'view'): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const state = await getUserAuthState(user.id);
  if (state && (await mustEnrollTwoFactor(state))) redirect(TWO_FACTOR_SETUP_PATH);
  if (module && !can(user.role, module, action)) redirect('/forbidden');
  return user;
}
