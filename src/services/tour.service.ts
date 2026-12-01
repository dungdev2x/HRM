import 'server-only';
import { execute, query } from '@/lib/db';
import { can } from '@/lib/permissions';
import { TOURS } from '@/tours/definitions';
import type { TourDefinition, TourWithStatus } from '@/tours/types';
import type { SessionUser } from '@/types';

/** Cac tour phu hop voi quyen cua nguoi dung */
export function toursForUser(user: SessionUser): TourDefinition[] {
  return TOURS.filter(
    (t) =>
      (!t.requiresEmployee || !!user.employee_id) &&
      (t.requires ?? []).every((r) => can(user.role, r.module, r.action ?? 'view')),
  );
}

/** Tour + trang thai da xem cua nguoi dung */
export async function getToursWithStatus(user: SessionUser): Promise<TourWithStatus[]> {
  const tours = toursForUser(user);
  const progress = await query<{ tour_key: string; status: 'completed' | 'dismissed'; role_code: string | null }>(
    'SELECT tour_key, status, role_code FROM user_tour_progress WHERE user_id = ?',
    [user.id],
  );
  const map = new Map(progress.map((p) => [p.tour_key, p]));
  return tours.map((t) => {
    const p = map.get(t.key);
    // Doi vai tro: tour da xem voi vai tro cu duoc coi la "moi" de goi y xem lai
    const status = p && p.role_code === user.role ? p.status : 'new';
    return {
      key: t.key,
      title: t.title,
      description: t.description,
      audience: t.audience,
      stepCount: t.steps.length,
      status,
      steps: t.steps,
    };
  });
}

export async function saveTourProgress(
  user: SessionUser,
  tourKey: string,
  status: 'completed' | 'dismissed',
  lastStep: number,
): Promise<void> {
  if (!toursForUser(user).some((t) => t.key === tourKey)) return;
  await execute(
    `INSERT INTO user_tour_progress (user_id, tour_key, status, role_code, last_step) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE status = VALUES(status), role_code = VALUES(role_code), last_step = VALUES(last_step)`,
    [user.id, tourKey, status, user.role, lastStep],
  );
}

/** Dat lai: xem lai toan bo tour tu dau */
export async function resetTourProgress(user: SessionUser): Promise<void> {
  await execute('DELETE FROM user_tour_progress WHERE user_id = ?', [user.id]);
}
