import 'server-only';
import { query } from './db';
import { setPermissionMap } from './permissions';

/** Thoi gian song cua bo nho dem quyen (ms); sau thoi gian nay se nap lai tu DB */
const TTL_MS = 30_000;

declare global {
  // eslint-disable-next-line no-var
  var __hrmPermissionLoadedAt: number | undefined;
  // eslint-disable-next-line no-var
  var __hrmPermissionLoading: Promise<void> | undefined;
}

async function load(): Promise<void> {
  const rows = await query<{ role_code: string; module: string; action: string }>(
    `SELECT r.code AS role_code, rp.module, rp.action
     FROM role_permissions rp JOIN roles r ON r.id = rp.role_id`,
  );
  const map = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = map.get(r.role_code) ?? new Set<string>();
    set.add(`${r.module}:${r.action}`);
    map.set(r.role_code, set);
  }
  setPermissionMap(map);
  globalThis.__hrmPermissionLoadedAt = Date.now();
}

/**
 * Dam bao bang quyen trong bo nho con moi.
 * Duoc goi trong getCurrentUser() nen moi page / API da xac thuc deu co quyen moi nhat.
 */
export async function ensurePermissionsLoaded(force = false): Promise<void> {
  const fresh = globalThis.__hrmPermissionLoadedAt && Date.now() - globalThis.__hrmPermissionLoadedAt < TTL_MS;
  if (fresh && !force) return;
  if (!globalThis.__hrmPermissionLoading) {
    globalThis.__hrmPermissionLoading = load().finally(() => {
      globalThis.__hrmPermissionLoading = undefined;
    });
  }
  await globalThis.__hrmPermissionLoading;
}

/** Goi sau khi thay doi quyen de ap dung ngay */
export async function reloadPermissions(): Promise<void> {
  globalThis.__hrmPermissionLoadedAt = undefined;
  await ensurePermissionsLoaded(true);
}
