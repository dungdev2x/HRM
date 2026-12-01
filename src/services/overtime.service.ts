import 'server-only';
import { execute, getPool, insertRow, paginate, query, queryOne, queryScalar, transaction, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { scopeCondition, type AccessScope } from '@/lib/scope';
import type { ApprovalDecisionInput } from '@/lib/validation';
import { OVERTIME_DEFAULT_MULTIPLIER, type OvertimeRequestWithNames, type Paginated, type SessionUser } from '@/types';
import type { ApprovalDecisionResult } from '@/types/approval';
import type { OvertimeRequestInput } from '@/validations/leave';
import { cancelApproval, decideApproval, startApproval } from './approval-engine.service';
import { ensureBalance } from './leave-balance.service';
import { COMP_LEAVE_CODE } from './leave-request.service';

/**
 * DIEU KIEN SQL cho payroll: chi tra luong lam them cho don KHONG quy doi nghi bu.
 * Dung: `... FROM overtime_requests WHERE status = 'approved' AND ${PAYABLE_OVERTIME_CONDITION}`
 */
export const PAYABLE_OVERTIME_CONDITION = 'compensate_with_leave = 0';

/** Loai lam them duoc phep quy doi nghi bu */
export const COMP_ELIGIBLE_TYPES = ['weekend', 'holiday'] as const;

/** Don lam them co duoc tinh tien luong khong (false neu da quy doi nghi bu) */
export function isOvertimePayable(row: { compensate_with_leave: boolean | number }): boolean {
  return !row.compensate_with_leave;
}

/** So ngay nghi bu quy doi tu so gio (lam tron 0,5 ngay) */
export async function compLeaveDaysFor(hours: number, conn: Queryable = getPool()): Promise<number> {
  const perDay =
    Number((await queryScalar<string>("SELECT setting_value FROM system_settings WHERE setting_key = 'leave.comp_hours_per_day'", [], conn)) ?? 8) || 8;
  return Math.round((hours / perDay) * 2) / 2;
}

/** Cong / tru quy nghi bu (adjustment_days cua loai COMP, theo nam cua ngay lam them) */
async function adjustCompBalance(employeeId: number, workDate: string, days: number, conn: Queryable): Promise<void> {
  if (!days) return;
  const type = await queryOne<{ id: number }>('SELECT id FROM leave_types WHERE code = ?', [COMP_LEAVE_CODE], conn);
  if (!type) return;
  const balance = await ensureBalance(employeeId, type.id, Number(workDate.slice(0, 4)), conn);
  await execute('UPDATE leave_balances SET adjustment_days = adjustment_days + ? WHERE id = ?', [days, balance.id], conn);
}

/** Gioi han mem so gio lam them trong 1 ngay */
export const MAX_OVERTIME_HOURS_PER_DAY = 12;

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/** Khoang phut [start, end) cua don, xu ly qua nua dem */
function interval(start: string, end: string): [number, number] {
  const s = timeToMinutes(start);
  let e = timeToMinutes(end);
  if (e <= s) e += 1440;
  return [s, e];
}

/** So gio lam them tu gio bat dau/ket thuc (qua nua dem duoc cong 24h) */
export function computeOvertimeHours(start: string, end: string): number {
  const [s, e] = interval(start, end);
  return Math.round(((e - s) / 60) * 100) / 100;
}

const SELECT_OT = `
  SELECT ot.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name, u.full_name AS approver_name
  FROM overtime_requests ot
  JOIN employees e ON e.id = ot.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN users u ON u.id = ot.approver_id`;

export interface OvertimeFilter {
  status?: string;
  overtime_type?: string;
  department_id?: string;
  search?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

export async function listOvertimeRequests(scope: AccessScope, filter: OvertimeFilter): Promise<Paginated<OvertimeRequestWithNames>> {
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'ot.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('ot.status = ?', filter.status);
  w.add('ot.overtime_type = ?', filter.overtime_type);
  w.add('e.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  w.add('ot.work_date >= ?', filter.from);
  w.add('ot.work_date <= ?', filter.to);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  return paginate<OvertimeRequestWithNames>(
    `${SELECT_OT} ${w.sql()} ORDER BY ot.status = 'pending' DESC, ot.work_date DESC`,
    `SELECT COUNT(*) FROM overtime_requests ot JOIN employees e ON e.id = ot.employee_id ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getOvertimeRequest(id: number): Promise<OvertimeRequestWithNames> {
  const row = await queryOne<OvertimeRequestWithNames>(`${SELECT_OT} WHERE ot.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đơn làm thêm giờ');
  return row;
}

export async function createOvertimeRequest(employeeId: number, input: OvertimeRequestInput): Promise<number> {
  const hours = computeOvertimeHours(input.start_time, input.end_time);
  if (hours <= 0) throw new AppError('Thời gian làm thêm không hợp lệ', 422, { end_time: ['Giờ kết thúc phải khác giờ bắt đầu'] });

  const sameDay = await query<{ start_time: string; end_time: string; hours: number }>(
    "SELECT start_time, end_time, hours FROM overtime_requests WHERE employee_id = ? AND work_date = ? AND status IN ('pending','approved')",
    [employeeId, input.work_date],
  );
  const [ns, ne] = interval(input.start_time, input.end_time);
  for (const r of sameDay) {
    const [s, e] = interval(r.start_time, r.end_time);
    if (ns < e && s < ne) throw new ConflictError('Khung giờ làm thêm bị trùng với một đơn khác trong ngày');
  }
  const dayTotal = sameDay.reduce((sum, r) => sum + Number(r.hours), 0) + hours;
  if (dayTotal > MAX_OVERTIME_HOURS_PER_DAY) {
    throw new AppError(`Tổng giờ làm thêm trong ngày vượt quá ${MAX_OVERTIME_HOURS_PER_DAY} giờ`, 422, {
      end_time: [`Tổng trong ngày: ${dayTotal} giờ`],
    });
  }

  const compensate = Boolean(input.compensate_with_leave) && (COMP_ELIGIBLE_TYPES as readonly string[]).includes(input.overtime_type);
  if (input.compensate_with_leave && !compensate) {
    throw new AppError('Chỉ làm thêm vào ngày nghỉ hằng tuần hoặc ngày lễ mới được quy đổi nghỉ bù', 422, {
      compensate_with_leave: ['Chỉ áp dụng cho làm thêm ngày nghỉ / ngày lễ'],
    });
  }
  const id = await insertRow('overtime_requests', {
    employee_id: employeeId,
    work_date: input.work_date,
    start_time: input.start_time,
    end_time: input.end_time,
    hours,
    overtime_type: input.overtime_type,
    rate_multiplier: input.rate_multiplier ?? OVERTIME_DEFAULT_MULTIPLIER[input.overtime_type],
    compensate_with_leave: compensate,
    reason: input.reason,
  });

  await startApproval('overtime', id, employeeId, { days: null, amount: null });
  return id;
}

/** Duyet theo luong nhieu cap; khi duyet xong don quy doi nghi bu -> cong ngay nghi bu vao quy phep */
export async function decideOvertimeRequest(id: number, user: SessionUser, decision: ApprovalDecisionInput): Promise<ApprovalDecisionResult> {
  const req = await getOvertimeRequest(id);
  if (req.status !== 'pending') throw new ConflictError('Đơn đã được xử lý');
  let compDays = 0;
  const result = await transaction(async (conn) => {
    const r = await decideApproval('overtime', id, user, decision.decision, decision.reject_reason, conn);
    if (!r.final) return r;
    if (r.status === 'approved' && req.compensate_with_leave) compDays = await compLeaveDaysFor(Number(req.hours), conn);
    await updateRow(
      'overtime_requests',
      id,
      {
        status: r.status,
        approver_id: user.id,
        approved_at: new Date(),
        reject_reason: r.status === 'rejected' ? decision.reject_reason : null,
        comp_leave_days: r.status === 'approved' && req.compensate_with_leave ? compDays : null,
      },
      conn,
    );
    if (compDays > 0) await adjustCompBalance(req.employee_id, req.work_date, compDays, conn);
    return r;
  });
  if (result.final) {
    await notifyEmployee(req.employee_id, {
      title: result.status === 'approved' ? 'Đơn làm thêm giờ đã được duyệt' : 'Đơn làm thêm giờ bị từ chối',
      message:
        result.status === 'approved'
          ? `Ngày ${req.work_date}: ${req.hours} giờ${compDays > 0 ? ` · cộng ${compDays} ngày nghỉ bù` : ''}`
          : `Lý do: ${decision.reject_reason ?? ''}`,
      link: '/overtime',
      type: result.status === 'approved' ? 'success' : 'warning',
    });
  }
  return result;
}

/** Nguoi gui huy don dang cho; HR huy duoc ca don da duyet (khi chua tinh luong) */
export async function cancelOvertimeRequest(id: number, user: SessionUser): Promise<void> {
  const req = await getOvertimeRequest(id);
  const isManager = can(user.role, 'overtime', 'manage');
  if (req.status === 'pending') {
    if (req.employee_id !== user.employee_id && !isManager) throw new ForbiddenError();
  } else if (req.status === 'approved') {
    if (!isManager) throw new ForbiddenError('Chỉ bộ phận nhân sự được hủy đơn đã duyệt');
  } else {
    throw new ConflictError('Đơn không ở trạng thái có thể hủy');
  }
  await transaction(async (conn) => {
    await updateRow('overtime_requests', id, { status: 'cancelled' }, conn);
    await cancelApproval('overtime', id, conn);
    // Huy don da duyet co quy doi nghi bu -> tru lai quy nghi bu
    if (req.status === 'approved' && req.comp_leave_days) {
      await adjustCompBalance(req.employee_id, req.work_date, -Number(req.comp_leave_days), conn);
    }
  });
}
