import 'server-only';
import { execute, insertRow, query, queryOne, WhereBuilder } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import type { SessionUser } from '@/types';
import { KUDOS_TAG_LABELS, type KudosLeaderboardRow, type KudosReactionSummary, type KudosWithNames } from '@/types/engagement';
import type { KudosInput } from '@/validations/engagement';

export interface KudosFilter {
  tag?: string;
  department_id?: number;
  /** Chi nhung loi cam on gui cho / tu nguoi nay */
  employee_id?: number;
  limit?: number;
}

/** Bang tin ghi nhan: cong khai + nhung loi rieng tu ma minh la nguoi gui/nhan */
export async function listKudos(user: SessionUser, filter: KudosFilter = {}): Promise<KudosWithNames[]> {
  const w = new WhereBuilder();
  const me = user.employee_id ?? -1;
  if (!can(user.role, 'engagement', 'manage')) w.raw('(k.is_public = 1 OR k.from_employee_id = ? OR k.to_employee_id = ?)', me, me);
  w.add('k.value_tag = ?', filter.tag);
  w.add('te.department_id = ?', filter.department_id);
  if (filter.employee_id) w.raw('(k.from_employee_id = ? OR k.to_employee_id = ?)', filter.employee_id, filter.employee_id);
  const rows = await query<Omit<KudosWithNames, 'reactions'>>(
    `SELECT k.*, fe.full_name AS from_name, fp.name AS from_position, te.full_name AS to_name, tp.name AS to_position,
            td.name AS to_department
     FROM kudos k
     JOIN employees fe ON fe.id = k.from_employee_id
     JOIN employees te ON te.id = k.to_employee_id
     LEFT JOIN positions fp ON fp.id = fe.position_id
     LEFT JOIN positions tp ON tp.id = te.position_id
     LEFT JOIN departments td ON td.id = te.department_id
     ${w.sql()}
     ORDER BY k.created_at DESC, k.id DESC LIMIT ?`,
    [...w.params, filter.limit ?? 50],
  );
  if (rows.length === 0) return [];
  const reactions = await query<{ kudos_id: number; emoji: string; c: number; mine: number }>(
    `SELECT kudos_id, emoji, COUNT(*) AS c, SUM(user_id = ?) AS mine FROM kudos_reactions
     WHERE kudos_id IN (${rows.map(() => '?').join(',')}) GROUP BY kudos_id, emoji`,
    [user.id, ...rows.map((r) => r.id)],
  );
  return rows.map((r) => ({
    ...r,
    reactions: reactions
      .filter((x) => x.kudos_id === r.id)
      .map((x): KudosReactionSummary => ({ emoji: x.emoji, count: Number(x.c), mine: Number(x.mine) > 0 })),
  }));
}

export async function createKudos(user: SessionUser, input: KudosInput): Promise<number> {
  if (!user.employee_id) throw new AppError('Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên', 422);
  if (input.to_employee_id === user.employee_id) {
    throw new AppError('Bạn không thể gửi lời cảm ơn cho chính mình', 422, { to_employee_id: ['Hãy chọn một đồng nghiệp khác'] });
  }
  const target = await queryOne<{ id: number }>(
    "SELECT id FROM employees WHERE id = ? AND deleted_at IS NULL AND status NOT IN ('resigned','terminated')",
    [input.to_employee_id],
  );
  if (!target) throw new AppError('Đồng nghiệp không tồn tại', 422, { to_employee_id: ['Không tìm thấy đồng nghiệp'] });
  const id = await insertRow('kudos', { ...input, from_employee_id: user.employee_id });
  await notifyEmployee(input.to_employee_id, {
    title: `${user.full_name} gửi lời cảm ơn tới bạn`,
    message: `${KUDOS_TAG_LABELS[input.value_tag]}: ${input.message.slice(0, 180)}`,
    link: '/engagement',
    type: 'success',
  });
  return id;
}

export async function deleteKudos(id: number, user: SessionUser): Promise<void> {
  const row = await queryOne<{ from_employee_id: number }>('SELECT from_employee_id FROM kudos WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Lời cảm ơn');
  if (row.from_employee_id !== user.employee_id && !can(user.role, 'engagement', 'manage')) throw new ForbiddenError();
  await execute('DELETE FROM kudos WHERE id = ?', [id]);
}

/** Bat / tat 1 bieu tuong cam xuc cua nguoi dung tren loi cam on */
export async function toggleReaction(kudosId: number, user: SessionUser, emoji: string): Promise<boolean> {
  const visible = (await listKudos(user, { limit: 1000 })).some((k) => k.id === kudosId);
  if (!visible) throw new NotFoundError('Lời cảm ơn');
  const res = await execute('DELETE FROM kudos_reactions WHERE kudos_id = ? AND user_id = ? AND emoji = ?', [kudosId, user.id, emoji]);
  if (res.affectedRows > 0) return false;
  await execute('INSERT INTO kudos_reactions (kudos_id, user_id, emoji) VALUES (?, ?, ?)', [kudosId, user.id, emoji]);
  return true;
}

/** Nguoi nhan nhieu loi cam on nhat trong thang */
export async function getKudosLeaderboard(year: number, month: number, limit = 5): Promise<KudosLeaderboardRow[]> {
  const rows = await query<KudosLeaderboardRow>(
    `SELECT e.id AS employee_id, e.full_name, d.name AS department_name, COUNT(*) AS total
     FROM kudos k JOIN employees e ON e.id = k.to_employee_id LEFT JOIN departments d ON d.id = e.department_id
     WHERE YEAR(k.created_at) = ? AND MONTH(k.created_at) = ?
     GROUP BY e.id, e.full_name, d.name ORDER BY total DESC, e.full_name LIMIT ?`,
    [year, month, limit],
  );
  return rows.map((r) => ({ ...r, total: Number(r.total) }));
}

/** Thong ke tag duoc ghi nhan nhieu nhat (thang) */
export async function getKudosTagStats(year: number, month: number): Promise<{ tag: string; total: number }[]> {
  const rows = await query<{ tag: string; total: number }>(
    `SELECT value_tag AS tag, COUNT(*) AS total FROM kudos
     WHERE YEAR(created_at) = ? AND MONTH(created_at) = ? GROUP BY value_tag ORDER BY total DESC`,
    [year, month],
  );
  return rows.map((r) => ({ ...r, total: Number(r.total) }));
}
