import 'server-only';
import { insertRow, paginate, queryOne, transaction, updateRow, WhereBuilder } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { scopeCondition, type AccessScope } from '@/lib/scope';
import type { AttendanceAdjustmentWithNames, Paginated, SessionUser } from '@/types';
import type { ApprovalDecisionInput } from '@/lib/validation';
import type { AttendanceAdjustmentInput } from '@/validations/attendance';
import type { ApprovalDecisionResult } from '@/types/approval';
import { cancelApproval, decideApproval, startApproval } from './approval-engine.service';
import { upsertAttendanceTimes } from './attendance.service';

const SELECT_ADJUSTMENT = `
  SELECT aa.*, e.employee_code, e.full_name AS employee_name, u.full_name AS approver_name
  FROM attendance_adjustments aa
  JOIN employees e ON e.id = aa.employee_id
  LEFT JOIN users u ON u.id = aa.approver_id`;

export interface AdjustmentFilter {
  status?: string;
  search?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

export async function listAdjustments(scope: AccessScope, filter: AdjustmentFilter): Promise<Paginated<AttendanceAdjustmentWithNames>> {
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'aa.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('aa.status = ?', filter.status);
  w.add('aa.work_date >= ?', filter.from);
  w.add('aa.work_date <= ?', filter.to);
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  return paginate<AttendanceAdjustmentWithNames>(
    `${SELECT_ADJUSTMENT} ${w.sql()} ORDER BY aa.status = 'pending' DESC, aa.created_at DESC`,
    `SELECT COUNT(*) FROM attendance_adjustments aa JOIN employees e ON e.id = aa.employee_id ${w.sql()}`,
    w.params,
    filter.page,
    filter.pageSize,
  );
}

export async function getAdjustment(id: number): Promise<AttendanceAdjustmentWithNames> {
  const row = await queryOne<AttendanceAdjustmentWithNames>(`${SELECT_ADJUSTMENT} WHERE aa.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đơn giải trình');
  return row;
}

export async function createAdjustment(employeeId: number, input: AttendanceAdjustmentInput): Promise<number> {
  const pending = await queryOne<{ id: number }>(
    "SELECT id FROM attendance_adjustments WHERE employee_id = ? AND work_date = ? AND status = 'pending'",
    [employeeId, input.work_date],
  );
  if (pending) throw new ConflictError('Đã có đơn giải trình đang chờ duyệt cho ngày này');
  const id = await insertRow('attendance_adjustments', {
    employee_id: employeeId,
    work_date: input.work_date,
    requested_check_in: input.requested_check_in,
    requested_check_out: input.requested_check_out,
    reason: input.reason,
  });
  await startApproval('attendance_adjustment', id, employeeId, {});
  return id;
}

/** Duyet theo luong nhieu cap; duyet xong moi cap nhat gio cham cong */
export async function decideAdjustment(id: number, user: SessionUser, decision: ApprovalDecisionInput): Promise<ApprovalDecisionResult> {
  const adj = await getAdjustment(id);
  if (adj.status !== 'pending') throw new ConflictError('Đơn đã được xử lý');
  const result = await transaction(async (conn) => {
    const r = await decideApproval('attendance_adjustment', id, user, decision.decision, decision.reject_reason, conn);
    if (!r.final) return r;
    await updateRow(
      'attendance_adjustments',
      id,
      {
        status: r.status,
        approver_id: user.id,
        approved_at: new Date(),
        reject_reason: r.status === 'rejected' ? decision.reject_reason : null,
      },
      conn,
    );
    if (r.status === 'approved') {
      await upsertAttendanceTimes(
        adj.employee_id,
        adj.work_date,
        adj.requested_check_in,
        adj.requested_check_out,
        `Giải trình #${id}: ${adj.reason}`.slice(0, 255),
        conn,
      );
    }
    return r;
  });
  if (result.final) {
    await notifyEmployee(adj.employee_id, {
      title: result.status === 'approved' ? 'Giải trình chấm công đã được duyệt' : 'Giải trình chấm công bị từ chối',
      message:
        result.status === 'approved'
          ? `Giải trình ngày ${adj.work_date} đã được duyệt`
          : `Giải trình ngày ${adj.work_date} bị từ chối: ${decision.reject_reason ?? ''}`,
      link: '/attendance/adjustments',
      type: result.status === 'approved' ? 'success' : 'warning',
    });
  }
  return result;
}

export async function cancelAdjustment(id: number, user: SessionUser): Promise<void> {
  const adj = await getAdjustment(id);
  if (adj.status !== 'pending') throw new AppError('Chỉ có thể hủy đơn đang chờ duyệt', 409);
  if (adj.employee_id !== user.employee_id && !can(user.role, 'attendance', 'manage')) throw new ForbiddenError();
  await transaction(async (conn) => {
    await updateRow('attendance_adjustments', id, { status: 'cancelled' }, conn);
    await cancelApproval('attendance_adjustment', id, conn);
  });
}
