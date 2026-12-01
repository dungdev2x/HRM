import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { execute, getPool, query, queryOne, queryScalar, transaction, type Queryable } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee, notifyUsersWithPermission } from '@/lib/notify';
import { can } from '@/lib/permissions';
import type { SessionUser } from '@/types';
import type {
  LeaderboardRow,
  PointSource,
  PointsEntry,
  PointsEntryWithName,
  PointsRules,
  RedemptionStatus,
  RewardItem,
  RewardRedemption,
  SyncResult,
} from '@/types/points';
import type { ManualPointsInput, RedeemInput, RedemptionActionInput, RewardItemInput } from '@/validations/social';
import { getSettings } from './settings.service';

/**
 * DIEM THUONG & DOI QUA
 * - Moi khoan diem nam trong points_ledger voi khoa (employee, source_type, source_key) duy nhat
 *   -> cong diem tu dong chay lai bao nhieu lan cung khong bi trung.
 * - So du = tong points cua nhan vien.
 */

// ------------------------------------------------------------------
// Quy tac & so du
// ------------------------------------------------------------------

export async function getPointsRules(conn: Queryable = getPool()): Promise<PointsRules> {
  const s = await getSettings('points', conn);
  const n = (k: string, d: number): number => {
    const v = Number(s[`points.${k}`]);
    return Number.isFinite(v) ? v : d;
  };
  return {
    on_time_day: n('on_time_day', 2),
    streak_bonus_days: n('streak_bonus_days', 20),
    streak_bonus: n('streak_bonus', 50),
    kudos_received: n('kudos_received', 10),
    training_completed: n('training_completed', 30),
    employee_of_month: n('employee_of_month', 500),
  };
}

export async function getBalance(employeeId: number, conn: Queryable = getPool()): Promise<number> {
  return Number((await queryScalar<number>('SELECT COALESCE(SUM(points), 0) FROM points_ledger WHERE employee_id = ?', [employeeId], conn)) ?? 0);
}

export interface AwardInput {
  employeeId: number;
  points: number;
  reason: string;
  sourceType: PointSource;
  sourceKey: string;
  createdBy?: number | null;
  /** Thoi diem ghi nhan (mac dinh: bay gio) - dung ngay phat sinh de bieu do theo thang chinh xac */
  createdAt?: string;
}

/** Cong / tru diem. Tra ve true neu ghi moi (false = da ton tai khoa nguon) */
export async function awardPoints(input: AwardInput, conn: Queryable = getPool()): Promise<boolean> {
  if (input.points === 0) return false;
  const res = await execute(
    `INSERT IGNORE INTO points_ledger (employee_id, points, reason, source_type, source_key, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
    [
      input.employeeId,
      input.points,
      input.reason.slice(0, 255),
      input.sourceType,
      input.sourceKey.slice(0, 100),
      input.createdBy ?? null,
      input.createdAt ?? null,
    ],
    conn,
  );
  return res.affectedRows > 0;
}

// ------------------------------------------------------------------
// Cong diem tu dong (idempotent)
// ------------------------------------------------------------------

async function tableExists(name: string): Promise<boolean> {
  return (
    Number(
      (await queryScalar<number>('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [name])) ?? 0,
    ) > 0
  );
}

/** Ngay bat dau tinh diem: cau hinh points.sync_from, mac dinh ngay dau nam hien tai (co dinh trong nam de chuoi ngay on dinh) */
async function resolveSyncFrom(fromDate?: string): Promise<string> {
  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) return fromDate;
  const s = await getSettings('points');
  const v = s['points.sync_from'];
  if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return `${todayString().slice(0, 4)}-01-01`;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/**
 * Cong diem tu dong cho: ngay di lam dung gio, chuoi ngay dung gio, loi ghi nhan nhan duoc, khoa dao tao hoan thanh.
 * Chay lai bao nhieu lan cung an toan. Nen goi hang ngay (tac vu dinh ky).
 */
export async function syncAutomaticPoints(fromDate?: string): Promise<SyncResult> {
  const from = await resolveSyncFrom(fromDate);
  const to = todayString();
  const rules = await getPointsRules();
  let inserted = 0;

  // 1. Di lam dung gio
  if (rules.on_time_day > 0) {
    const r = await execute(
      `INSERT IGNORE INTO points_ledger (employee_id, points, reason, source_type, source_key, created_at)
       SELECT a.employee_id, ?, CONCAT('Đi làm đúng giờ ngày ', DATE_FORMAT(a.work_date, '%d/%m/%Y')), 'attendance_on_time', CONCAT('att:', a.work_date),
              COALESCE(a.check_in_at, TIMESTAMP(a.work_date))
       FROM attendance_records a
       WHERE a.work_date BETWEEN ? AND ? AND a.check_in_at IS NOT NULL AND a.late_minutes = 0`,
      [rules.on_time_day, from, to],
    );
    inserted += r.affectedRows;
  }

  // 2. Chuoi ngay dung gio: dem lien tiep theo ban ghi cham cong; di muon hoac nghi > 3 ngay lich lam dut chuoi
  if (rules.streak_bonus > 0 && rules.streak_bonus_days > 0) {
    const rows = await query<{ employee_id: number; work_date: string; late_minutes: number }>(
      `SELECT employee_id, work_date, late_minutes FROM attendance_records
       WHERE work_date BETWEEN ? AND ? AND check_in_at IS NOT NULL ORDER BY employee_id, work_date`,
      [from, to],
    );
    let currentEmp = -1;
    let streak = 0;
    let prevDate = '';
    for (const r of rows) {
      if (r.employee_id !== currentEmp) {
        currentEmp = r.employee_id;
        streak = 0;
        prevDate = '';
      }
      if (prevDate && daysBetween(prevDate, r.work_date) > 3) streak = 0;
      prevDate = r.work_date;
      if (Number(r.late_minutes) > 0) {
        streak = 0;
        continue;
      }
      streak++;
      if (streak % rules.streak_bonus_days === 0) {
        const ok = await awardPoints({
          employeeId: r.employee_id,
          points: rules.streak_bonus,
          reason: `Chuỗi ${rules.streak_bonus_days} ngày đúng giờ (đến ${r.work_date.split('-').reverse().join('/')})`,
          sourceType: 'attendance_streak',
          sourceKey: `streak:${r.work_date}`,
          createdAt: `${r.work_date} 18:00:00`,
        });
        if (ok) inserted++;
      }
    }
  }

  // 3. Loi ghi nhan nhan duoc (bang kudos cua module Gan ket, neu co)
  if (rules.kudos_received > 0 && (await tableExists('kudos'))) {
    const r = await execute(
      `INSERT IGNORE INTO points_ledger (employee_id, points, reason, source_type, source_key, created_at)
       SELECT k.to_employee_id, ?, CONCAT('Được ghi nhận bởi ', e.full_name), 'kudos_received', CONCAT('kudos:', k.id), k.created_at
       FROM kudos k JOIN employees e ON e.id = k.from_employee_id
       WHERE k.created_at >= ?`,
      [rules.kudos_received, from],
    );
    inserted += r.affectedRows;
  }

  // 4. Hoan thanh dao tao
  if (rules.training_completed > 0 && (await tableExists('training_enrollments'))) {
    const r = await execute(
      `INSERT IGNORE INTO points_ledger (employee_id, points, reason, source_type, source_key, created_at)
       SELECT en.employee_id, ?, CONCAT('Hoàn thành khóa ', c.title), 'training_completed', CONCAT('training:', en.id),
              LEAST(NOW(), TIMESTAMP(c.end_date, '17:00:00'))
       FROM training_enrollments en JOIN training_courses c ON c.id = en.course_id
       WHERE en.status = 'completed' AND c.end_date >= ?`,
      [rules.training_completed, from],
    );
    inserted += r.affectedRows;
  }

  return { inserted, from, to };
}

declare global {
  // eslint-disable-next-line no-var
  var __hrmPointsSyncedAt: number | undefined;
}

/** Chay dong bo diem toi da 1 lan / gio (goi khi mo trang Diem thuong) */
export async function maybeSyncAutomaticPoints(): Promise<void> {
  const last = globalThis.__hrmPointsSyncedAt ?? 0;
  if (Date.now() - last < 3600_000) return;
  globalThis.__hrmPointsSyncedAt = Date.now();
  try {
    await syncAutomaticPoints();
  } catch (err) {
    console.error('[POINTS] Dong bo diem that bai', err);
  }
}

// ------------------------------------------------------------------
// Lich su, bieu do, bang xep hang
// ------------------------------------------------------------------

export async function listHistory(employeeId: number, limit = 50): Promise<PointsEntry[]> {
  return query<PointsEntry>('SELECT * FROM points_ledger WHERE employee_id = ? ORDER BY created_at DESC, id DESC LIMIT ?', [employeeId, limit]);
}

/** Diem kiem duoc moi thang (6 thang gan nhat), khong tinh doi qua */
export async function monthlyEarned(employeeId: number, months = 6): Promise<{ month: string; points: number }[]> {
  const today = todayString();
  const [y, m] = today.split('-').map(Number);
  const list: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    list.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  const rows = await query<{ ym: string; total: number }>(
    `SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, SUM(points) AS total FROM points_ledger
     WHERE employee_id = ? AND points > 0 AND source_type NOT IN ('redemption_refund') AND created_at >= ?
     GROUP BY ym`,
    [employeeId, `${list[0]}-01`],
  );
  const map = new Map(rows.map((r) => [r.ym, Number(r.total)]));
  return list.map((ym) => ({ month: ym, points: map.get(ym) ?? 0 }));
}

/** Bang xep hang theo diem kiem duoc (khong tru diem doi qua) */
export async function leaderboard(period: 'month' | 'all', limit = 10): Promise<LeaderboardRow[]> {
  const monthStart = `${todayString().slice(0, 7)}-01`;
  const rows = await query<LeaderboardRow>(
    `SELECT e.id AS employee_id, e.full_name, d.name AS department_name, SUM(p.points) AS points
     FROM points_ledger p
     JOIN employees e ON e.id = p.employee_id
     LEFT JOIN departments d ON d.id = e.department_id
     WHERE p.points > 0 AND p.source_type NOT IN ('redemption_refund') ${period === 'month' ? 'AND p.created_at >= ?' : ''}
       AND e.deleted_at IS NULL
     GROUP BY e.id, e.full_name, d.name
     ORDER BY points DESC, e.full_name LIMIT ?`,
    period === 'month' ? [monthStart, limit] : [limit],
  );
  return rows.map((r) => ({ ...r, points: Number(r.points) }));
}

/** So cai cuoi cung cua ledger (cho HR) */
export async function listLedger(limit = 200): Promise<PointsEntryWithName[]> {
  return query<PointsEntryWithName>(
    `SELECT p.*, e.full_name AS employee_name, e.employee_code FROM points_ledger p
     JOIN employees e ON e.id = p.employee_id ORDER BY p.id DESC LIMIT ?`,
    [limit],
  );
}

export async function manualAdjust(user: SessionUser, input: ManualPointsInput): Promise<void> {
  if (!can(user.role, 'points', 'manage')) throw new ForbiddenError();
  const emp = await queryOne<{ id: number }>('SELECT id FROM employees WHERE id = ? AND deleted_at IS NULL', [input.employee_id]);
  if (!emp) throw new NotFoundError('Nhân viên');
  if (input.points < 0) {
    const balance = await getBalance(input.employee_id);
    if (balance + input.points < 0) throw new AppError(`Số dư hiện tại chỉ còn ${balance} điểm`, 422, { points: ['Không thể trừ quá số dư'] });
  }
  await awardPoints({
    employeeId: input.employee_id,
    points: input.points,
    reason: input.reason,
    sourceType: 'manual',
    sourceKey: `manual:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    createdBy: user.id,
  });
  await notifyEmployee(input.employee_id, {
    title: input.points > 0 ? `Bạn được cộng ${input.points} điểm thưởng` : `Bạn bị trừ ${-input.points} điểm thưởng`,
    message: input.reason,
    link: '/points',
    type: 'info',
  });
}

// ------------------------------------------------------------------
// Danh muc qua
// ------------------------------------------------------------------

export async function listRewardItems(activeOnly: boolean): Promise<RewardItem[]> {
  return query<RewardItem>(`SELECT * FROM reward_items ${activeOnly ? 'WHERE is_active = 1' : ''} ORDER BY sort_order, points_cost, id`);
}

export async function getRewardItem(id: number, conn: Queryable = getPool()): Promise<RewardItem> {
  const item = await queryOne<RewardItem>('SELECT * FROM reward_items WHERE id = ?', [id], conn);
  if (!item) throw new NotFoundError('Quà');
  return item;
}

export async function createRewardItem(input: RewardItemInput): Promise<number> {
  const r = await execute(
    'INSERT INTO reward_items (name, description, image_url, points_cost, stock, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [input.name, input.description, input.image_url, input.points_cost, input.stock, input.is_active, input.sort_order],
  );
  return r.insertId;
}

export async function updateRewardItem(id: number, input: RewardItemInput): Promise<void> {
  await getRewardItem(id);
  await execute(
    'UPDATE reward_items SET name = ?, description = ?, image_url = ?, points_cost = ?, stock = ?, is_active = ?, sort_order = ? WHERE id = ?',
    [input.name, input.description, input.image_url, input.points_cost, input.stock, input.is_active, input.sort_order, id],
  );
}

/** Xoa qua; neu da co nguoi doi thi chi ngung hien thi */
export async function deleteRewardItem(id: number): Promise<'deleted' | 'deactivated'> {
  await getRewardItem(id);
  const used = Number((await queryScalar<number>('SELECT COUNT(*) FROM reward_redemptions WHERE reward_item_id = ?', [id])) ?? 0);
  if (used > 0) {
    await execute('UPDATE reward_items SET is_active = 0 WHERE id = ?', [id]);
    return 'deactivated';
  }
  await execute('DELETE FROM reward_items WHERE id = ?', [id]);
  return 'deleted';
}

// ------------------------------------------------------------------
// Doi qua
// ------------------------------------------------------------------

const SELECT_REDEMPTION = `
  SELECT r.*, e.full_name AS employee_name, e.employee_code, i.name AS item_name, u.full_name AS handler_name
  FROM reward_redemptions r
  JOIN employees e ON e.id = r.employee_id
  JOIN reward_items i ON i.id = r.reward_item_id
  LEFT JOIN users u ON u.id = r.handled_by`;

export async function listRedemptions(filter: { employeeId?: number; status?: RedemptionStatus } = {}): Promise<RewardRedemption[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.employeeId) {
    where.push('r.employee_id = ?');
    params.push(filter.employeeId);
  }
  if (filter.status) {
    where.push('r.status = ?');
    params.push(filter.status);
  }
  return query<RewardRedemption>(
    `${SELECT_REDEMPTION} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY FIELD(r.status, 'pending','approved','delivered','rejected','cancelled'), r.id DESC LIMIT 200`,
    params,
  );
}

async function getRedemption(id: number, conn: Queryable = getPool()): Promise<RewardRedemption> {
  const r = await queryOne<RewardRedemption>(`${SELECT_REDEMPTION} WHERE r.id = ?`, [id], conn);
  if (!r) throw new NotFoundError('Yêu cầu đổi quà');
  return r;
}

/** Nhan vien doi qua: kiem tra so du + ton kho trong 1 transaction */
export async function redeem(user: SessionUser, input: RedeemInput): Promise<number> {
  const employeeId = user.employee_id;
  if (!employeeId) throw new AppError('Tài khoản chưa liên kết hồ sơ nhân viên', 422);
  const id = await transaction(async (conn: PoolConnection) => {
    // Khoa ban ghi nhan vien de tranh doi qua dong thoi vuot so du
    await execute('SELECT id FROM employees WHERE id = ? FOR UPDATE', [employeeId], conn);
    const [item] = await query<RewardItem>('SELECT * FROM reward_items WHERE id = ? FOR UPDATE', [input.reward_item_id], conn);
    if (!item || !item.is_active) throw new NotFoundError('Quà');
    if (item.stock !== null && item.stock <= 0) throw new ConflictError('Quà này đã hết');
    const balance = await getBalance(employeeId, conn);
    if (balance < item.points_cost) throw new AppError(`Bạn còn ${balance} điểm, chưa đủ ${item.points_cost} điểm để đổi quà này`, 422);
    const r = await execute(
      'INSERT INTO reward_redemptions (employee_id, reward_item_id, points_cost, note) VALUES (?, ?, ?, ?)',
      [employeeId, item.id, item.points_cost, input.note],
      conn,
    );
    await awardPoints(
      { employeeId, points: -item.points_cost, reason: `Đổi quà: ${item.name}`, sourceType: 'redemption', sourceKey: `redeem:${r.insertId}`, createdBy: user.id },
      conn,
    );
    if (item.stock !== null) await execute('UPDATE reward_items SET stock = stock - 1 WHERE id = ?', [item.id], conn);
    return r.insertId;
  });
  await notifyUsersWithPermission('points', 'manage', {
    title: `${user.full_name} đổi quà`,
    message: 'Có yêu cầu đổi quà mới cần xử lý.',
    link: '/points/manage',
    type: 'approval',
    email: false,
  });
  return id;
}

/** Hoan diem + tra ton kho cho yeu cau bi tu choi / huy */
async function refund(redemption: RewardRedemption, userId: number, conn: PoolConnection): Promise<void> {
  await awardPoints(
    {
      employeeId: redemption.employee_id,
      points: redemption.points_cost,
      reason: `Hoàn điểm đổi quà: ${redemption.item_name}`,
      sourceType: 'redemption_refund',
      sourceKey: `refund:${redemption.id}`,
      createdBy: userId,
    },
    conn,
  );
  await execute('UPDATE reward_items SET stock = stock + 1 WHERE id = ? AND stock IS NOT NULL', [redemption.reward_item_id], conn);
}

/** Nhan vien tu huy yeu cau dang cho */
export async function cancelRedemption(id: number, user: SessionUser): Promise<void> {
  await transaction(async (conn) => {
    const r = await getRedemption(id, conn);
    if (r.employee_id !== user.employee_id) throw new ForbiddenError();
    if (r.status !== 'pending') throw new ConflictError('Chỉ hủy được yêu cầu đang chờ duyệt');
    await execute("UPDATE reward_redemptions SET status = 'cancelled', handled_at = NOW() WHERE id = ?", [id], conn);
    await refund(r, user.id, conn);
  });
}

const TRANSITIONS: Record<RedemptionStatus, RedemptionStatus[]> = {
  pending: ['approved', 'rejected', 'delivered'],
  approved: ['delivered', 'rejected'],
  delivered: [],
  rejected: [],
  cancelled: [],
};

/** HR xu ly yeu cau: duyet / da trao / tu choi (tu choi = hoan diem) */
export async function handleRedemption(id: number, user: SessionUser, input: RedemptionActionInput): Promise<void> {
  if (!can(user.role, 'points', 'manage')) throw new ForbiddenError();
  const r = await transaction(async (conn) => {
    const current = await getRedemption(id, conn);
    if (!TRANSITIONS[current.status].includes(input.status)) {
      throw new ConflictError(`Không thể chuyển từ trạng thái hiện tại sang "${input.status}"`);
    }
    await execute(
      'UPDATE reward_redemptions SET status = ?, note = COALESCE(?, note), handled_by = ?, handled_at = NOW() WHERE id = ?',
      [input.status, input.note, user.id, id],
      conn,
    );
    if (input.status === 'rejected') await refund(current, user.id, conn);
    return current;
  });
  const messages: Record<string, string> = {
    approved: `Yêu cầu đổi "${r.item_name}" đã được duyệt, quà sẽ sớm được trao.`,
    delivered: `Bạn đã nhận quà "${r.item_name}". Cảm ơn những đóng góp của bạn!`,
    rejected: `Yêu cầu đổi "${r.item_name}" bị từ chối, ${r.points_cost} điểm đã được hoàn lại.${input.note ? ` Lý do: ${input.note}` : ''}`,
  };
  await notifyEmployee(r.employee_id, { title: 'Cập nhật yêu cầu đổi quà', message: messages[input.status], link: '/points', type: 'info' });
}
