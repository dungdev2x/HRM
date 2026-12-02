import 'server-only';
import { insertRow, paginate, queryOne, queryScalar, transaction, updateRow, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { scopeCondition, type AccessScope } from '@/lib/scope';
import type { ApprovalDecisionInput } from '@/lib/validation';
import { getHolidaySet, listWorkingDays } from '@/lib/workdays';
import type { LeaveRequestWithNames, LeaveSession, LeaveType, Paginated, SessionUser } from '@/types';
import type { ApprovalDecisionResult } from '@/types/approval';
import type { LeaveRequestInput } from '@/validations/leave';
import { cancelApproval, decideApproval, startApproval } from './approval-engine.service';
import { adjustUsedDays, ensureBalance } from './leave-balance.service';
import { getLeaveUsageRule } from './leave-policy.service';
import { getLeaveType } from './leave-type.service';

/** Ma loai nghi bu (quy doi tu lam them gio ngay nghi / le) */
export const COMP_LEAVE_CODE = 'COMP';

/** Loai nghi co theo doi quy phep (co so ngay/nam hoac la nghi bu) */
export function tracksBalance(type: Pick<LeaveType, 'days_per_year' | 'code'>): boolean {
  return Number(type.days_per_year) > 0 || type.code === COMP_LEAVE_CODE;
}

/**
 * Tinh so ngay nghi: chi tinh ngay lam viec (Thu 2 - Thu 6, tru ngay le);
 * ngay dau/cuoi nghi nua buoi = 0.5.
 */
export async function calculateLeaveDays(
  start: string,
  end: string,
  startSession: LeaveSession = 'full',
  endSession: LeaveSession = 'full',
): Promise<number> {
  if (end < start) return 0;
  const holidays = await getHolidaySet(start, end);
  const days = listWorkingDays(start, end, { holidays });
  let total = 0;
  for (const d of days) {
    let v = 1;
    if (d === start && startSession !== 'full') v = 0.5;
    if (d === end && end !== start && endSession !== 'full') v = 0.5;
    total += v;
  }
  return total;
}

const SELECT_REQUEST = `
  SELECT lr.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
    lt.name AS leave_type_name, h.full_name AS handover_name, u.full_name AS approver_name
  FROM leave_requests lr
  JOIN employees e ON e.id = lr.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  JOIN leave_types lt ON lt.id = lr.leave_type_id
  LEFT JOIN employees h ON h.id = lr.handover_to
  LEFT JOIN users u ON u.id = lr.approver_id`;

export interface LeaveRequestFilter {
  status?: string;
  leave_type_id?: string;
  department_id?: string;
  search?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

export async function listLeaveRequests(scope: AccessScope, filter: LeaveRequestFilter): Promise<Paginated<LeaveRequestWithNames>> {
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'lr.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('lr.status = ?', filter.status);
  w.add('lr.leave_type_id = ?', filter.leave_type_id ? Number(filter.leave_type_id) : undefined);
  w.add('e.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  w.add('lr.end_date >= ?', filter.from);
  w.add('lr.start_date <= ?', filter.to);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  return paginate<LeaveRequestWithNames>(
    `${SELECT_REQUEST} ${w.sql()} ORDER BY lr.status = 'pending' DESC, lr.start_date DESC`,
    `SELECT COUNT(*) FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getLeaveRequest(id: number): Promise<LeaveRequestWithNames> {
  const row = await queryOne<LeaveRequestWithNames>(`${SELECT_REQUEST} WHERE lr.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đơn nghỉ phép');
  return row;
}

/** Tao don nghi phep cho nhan vien (da xac dinh employeeId) */
export async function createLeaveRequest(employeeId: number, input: LeaveRequestInput): Promise<number> {
  const type = await getLeaveType(input.leave_type_id);
  if (!type.is_active) throw new AppError('Loại nghỉ phép đã ngừng sử dụng', 422, { leave_type_id: ['Loại nghỉ phép đã ngừng sử dụng'] });
  if (type.requires_attachment && !input.attachment_url) {
    throw new AppError('Loại nghỉ này yêu cầu đính kèm giấy tờ', 422, { attachment_url: ['Vui lòng đính kèm giấy tờ chứng minh'] });
  }
  if (input.handover_to === employeeId) {
    throw new AppError('Người nhận bàn giao không hợp lệ', 422, { handover_to: ['Không thể bàn giao cho chính mình'] });
  }
  const totalDays = await calculateLeaveDays(input.start_date, input.end_date, input.start_session, input.end_session);
  if (totalDays <= 0) {
    throw new AppError('Khoảng thời gian nghỉ không có ngày làm việc nào', 422, { end_date: ['Không có ngày làm việc trong khoảng đã chọn'] });
  }

  const overlap = await queryOne<{ id: number }>(
    `SELECT id FROM leave_requests WHERE employee_id = ? AND status IN ('pending','approved')
     AND start_date <= ? AND end_date >= ? LIMIT 1`,
    [employeeId, input.end_date, input.start_date],
  );
  if (overlap) throw new ConflictError('Khoảng thời gian này trùng với một đơn nghỉ khác đang chờ duyệt hoặc đã duyệt');

  const year = Number(input.start_date.slice(0, 4));
  if (tracksBalance(type)) {
    const balance = await ensureBalance(employeeId, type.id, year);
    const pendingDays = Number(
      (await queryScalar<number>(
        `SELECT COALESCE(SUM(total_days), 0) FROM leave_requests
         WHERE employee_id = ? AND leave_type_id = ? AND status = 'pending' AND YEAR(start_date) = ?`,
        [employeeId, type.id, year],
      )) ?? 0,
    );
    const remaining =
      Number(balance.entitled_days) + Number(balance.carried_over_days) + Number(balance.adjustment_days) - Number(balance.used_days) - pendingDays;
    // Chinh sach phep nam: khoa phep trong thoi gian thu viec / cho phep ung truoc (so du am)
    const rule = await getLeaveUsageRule(employeeId, type.id, year);
    if (rule.lockedUntil && input.start_date <= rule.lockedUntil) {
      const [y, m, d] = rule.lockedUntil.split('-');
      throw new AppError(`Theo chính sách, phép năm chỉ được sử dụng sau thời gian thử việc (kết thúc ngày ${d}/${m}/${y})`, 422, {
        start_date: ['Ngày nghỉ nằm trong thời gian thử việc'],
      });
    }
    if (totalDays > remaining + rule.negativeLimit) {
      const borrow = rule.negativeLimit > 0 ? `, được ứng trước tối đa ${rule.negativeLimit} ngày` : '';
      throw new AppError(`Không đủ ngày phép: còn ${Math.max(0, remaining)} ngày (đã trừ đơn chờ duyệt${borrow}), yêu cầu ${totalDays} ngày`, 422, {
        leave_type_id: [`Số ngày phép còn lại: ${Math.max(0, remaining)}`],
      });
    }
  }

  const id = await insertRow('leave_requests', {
    employee_id: employeeId,
    leave_type_id: type.id,
    start_date: input.start_date,
    end_date: input.end_date,
    start_session: input.start_session,
    end_session: input.end_session,
    total_days: totalDays,
    reason: input.reason,
    attachment_url: input.attachment_url,
    handover_to: input.handover_to,
  });

  // Khoi tao luong duyet (bo may tu bao nguoi duyet buoc dau)
  await startApproval('leave', id, employeeId, { days: totalDays });
  if (input.handover_to) {
    await notifyEmployee(input.handover_to, {
      title: 'Bạn được chỉ định nhận bàn giao công việc',
      message: `Trong thời gian ${input.start_date} → ${input.end_date}`,
      link: `/leave/${id}`,
    });
  }
  return id;
}

/**
 * Duyet / tu choi theo luong duyet nhieu cap.
 * Chi khi buoc cuoi duoc duyet (hoac bi tu choi o bat ky buoc nao) moi cap nhat trang thai don va quy phep.
 */
export async function decideLeaveRequest(id: number, user: SessionUser, decision: ApprovalDecisionInput): Promise<ApprovalDecisionResult> {
  const req = await getLeaveRequest(id);
  if (req.status !== 'pending') throw new ConflictError('Đơn đã được xử lý');
  const type = await getLeaveType(req.leave_type_id);
  const result = await transaction(async (conn) => {
    const r = await decideApproval('leave', id, user, decision.decision, decision.reject_reason, conn);
    if (!r.final) return r;
    await updateRow(
      'leave_requests',
      id,
      {
        status: r.status,
        approver_id: user.id,
        approved_at: new Date(),
        reject_reason: r.status === 'rejected' ? decision.reject_reason : null,
      },
      conn,
    );
    if (r.status === 'approved' && tracksBalance(type)) {
      await adjustUsedDays(req.employee_id, req.leave_type_id, Number(req.start_date.slice(0, 4)), Number(req.total_days), conn);
    }
    return r;
  });
  if (result.final) {
    await notifyEmployee(req.employee_id, {
      title: result.status === 'approved' ? 'Đơn nghỉ phép đã được duyệt' : 'Đơn nghỉ phép bị từ chối',
      message:
        result.status === 'approved'
          ? `${req.leave_type_name}: ${req.start_date} → ${req.end_date}`
          : `Lý do: ${decision.reject_reason ?? ''}`,
      link: `/leave/${id}`,
      type: result.status === 'approved' ? 'success' : 'warning',
    });
  }
  return result;
}

/**
 * Huy don:
 * - Nguoi gui duoc huy don dang cho duyet, hoac don da duyet nhung chua den ngay nghi
 * - HR (manage) duoc huy bat ky don chua bi tu choi
 * Don da duyet bi huy se hoan lai ngay phep.
 */
export async function cancelLeaveRequest(id: number, user: SessionUser): Promise<void> {
  const req = await getLeaveRequest(id);
  if (req.status !== 'pending' && req.status !== 'approved') throw new ConflictError('Đơn không ở trạng thái có thể hủy');
  const isOwner = req.employee_id === user.employee_id;
  const isManager = can(user.role, 'leave', 'manage');
  if (!isOwner && !isManager) throw new ForbiddenError();
  if (req.status === 'approved' && !isManager && req.start_date <= todayString()) {
    throw new AppError('Đơn đã duyệt và đã đến ngày nghỉ, vui lòng liên hệ bộ phận nhân sự để hủy', 409);
  }
  const type = await getLeaveType(req.leave_type_id);
  await transaction(async (conn) => {
    await updateRow('leave_requests', id, { status: 'cancelled' }, conn);
    await cancelApproval('leave', id, conn);
    if (req.status === 'approved' && tracksBalance(type)) {
      await adjustUsedDays(req.employee_id, req.leave_type_id, Number(req.start_date.slice(0, 4)), -Number(req.total_days), conn);
    }
  });
}
