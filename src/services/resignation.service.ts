import 'server-only';
import { execute, getPool, insertRow, paginate, queryOne, transaction, updateRow, WhereBuilder, type Queryable } from '@/lib/db';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee, notifyManagerOf, notifyRoles } from '@/lib/notify';
import { inScope, scopeCondition, type AccessScope } from '@/lib/scope';
import type { Employee, Paginated, ResignationRequestWithNames, ResignationStatus, SessionUser } from '@/types';
import type { ResignationApprovalInput, ResignationCompleteInput, ResignationInput } from '@/validations/resignation';
import { addJobHistory } from './employee.service';
import type { ApprovalDecisionResult } from '@/types/approval';
import { cancelApproval, decideApproval, startApproval } from './approval-engine.service';
import { startOffboarding } from './onboarding.service';

const SELECT_RESIGNATION = `
  SELECT r.*, e.full_name AS employee_name, e.employee_code, d.name AS department_name,
         h.full_name AS handover_name, u.full_name AS approver_name
  FROM resignation_requests r
  JOIN employees e ON e.id = r.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN employees h ON h.id = r.handover_to
  LEFT JOIN users u ON u.id = r.approver_id`;

export interface ResignationFilter {
  search?: string;
  status?: ResignationStatus;
}

export async function listResignations(
  filter: ResignationFilter,
  scope: AccessScope,
  page = 1,
  pageSize = 20,
): Promise<Paginated<ResignationRequestWithNames>> {
  const w = new WhereBuilder();
  w.like(['e.full_name', 'e.employee_code'], filter.search);
  w.add('r.status = ?', filter.status);
  const sc = scopeCondition(scope, 'r.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  return paginate<ResignationRequestWithNames>(
    `${SELECT_RESIGNATION} ${w.sql()} ORDER BY r.submitted_date DESC, r.id DESC`,
    `SELECT COUNT(*) FROM resignation_requests r JOIN employees e ON e.id = r.employee_id ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getResignation(id: number, conn: Queryable = getPool()): Promise<ResignationRequestWithNames> {
  const row = await queryOne<ResignationRequestWithNames>(`${SELECT_RESIGNATION} WHERE r.id = ?`, [id], conn);
  if (!row) throw new NotFoundError('Đơn nghỉ việc');
  return row;
}

/** Nop don: nhan vien nop cho chinh minh; HR (scope all) co the nop thay */
export async function createResignation(input: ResignationInput, user: SessionUser, scope: AccessScope): Promise<number> {
  const employeeId = scope.kind === 'all' ? (input.employee_id ?? user.employee_id) : user.employee_id;
  if (!employeeId) throw new AppError('Tài khoản chưa liên kết hồ sơ nhân viên', 422, { employee_id: ['Vui lòng chọn nhân viên'] });
  const submitted = input.submitted_date ?? todayString();
  if (input.expected_last_day < submitted) {
    throw new AppError('Ngày làm việc cuối phải sau ngày nộp đơn', 422, { expected_last_day: ['Ngày không hợp lệ'] });
  }
  const pending = await queryOne<{ id: number }>(
    "SELECT id FROM resignation_requests WHERE employee_id = ? AND status IN ('pending','approved')",
    [employeeId],
  );
  if (pending) throw new ConflictError('Nhân viên đã có đơn nghỉ việc đang xử lý');
  const id = await insertRow('resignation_requests', {
    employee_id: employeeId,
    submitted_date: submitted,
    expected_last_day: input.expected_last_day,
    reason: input.reason,
    handover_to: input.handover_to,
    handover_note: input.handover_note,
  });
  await startApproval('resignation', id, employeeId, {});
  return id;
}

/**
 * Duyet theo luong nhieu cap (mac dinh: quan ly truc tiep -> Phong Nhan su).
 * Ngay lam viec cuoi chinh thuc lay theo nguoi duyet buoc cuoi.
 */
export async function decideResignation(id: number, input: ResignationApprovalInput, user: SessionUser): Promise<ApprovalDecisionResult> {
  const r = await getResignation(id);
  if (r.status !== 'pending') throw new ConflictError('Đơn đã được xử lý');
  const result = await transaction(async (conn) => {
    const res = await decideApproval('resignation', id, user, input.decision, input.reject_reason, conn);
    if (!res.final) return res;
    await updateRow(
      'resignation_requests',
      id,
      {
        status: res.status,
        approver_id: user.id,
        approved_at: new Date(),
        reject_reason: res.status === 'rejected' ? input.reject_reason : null,
        approved_last_day: res.status === 'approved' ? (input.approved_last_day ?? r.expected_last_day) : null,
      },
      conn,
    );
    return res;
  });
  if (result.final && result.status === 'approved') {
    // Mo checklist ban giao / thu hoi tai san; loi o day khong duoc lam hong viec duyet don
    try {
      await startOffboarding(r.employee_id, input.approved_last_day ?? r.expected_last_day);
    } catch (err) {
      console.error('[OFFBOARDING] Khong tao duoc checklist nghi viec', err);
    }
  }
  if (result.final) {
    await notifyEmployee(r.employee_id, {
      title: result.status === 'approved' ? 'Đơn nghỉ việc đã được duyệt' : 'Đơn nghỉ việc bị từ chối',
      message: result.status === 'rejected' ? (input.reject_reason ?? undefined) : undefined,
      link: '/resignations',
      type: result.status === 'approved' ? 'success' : 'warning',
    });
  }
  return result;
}

/** Hoan tat nghi viec: cap nhat ho so, ghi qua trinh, khoa tai khoan */
export async function completeResignation(id: number, input: ResignationCompleteInput, user: SessionUser): Promise<void> {
  await transaction(async (conn) => {
    const r = await getResignation(id, conn);
    if (r.status !== 'approved') throw new ConflictError('Chỉ hoàn tất được đơn đã duyệt');
    const lastDay = r.approved_last_day ?? r.expected_last_day;
    const emp = await queryOne<Employee>('SELECT * FROM employees WHERE id = ?', [r.employee_id], conn);
    if (!emp) throw new NotFoundError('Nhân viên');
    await updateRow(
      'resignation_requests',
      id,
      { status: 'completed', assets_returned: input.assets_returned, final_settlement_done: input.final_settlement_done },
      conn,
    );
    await execute(
      "UPDATE employees SET status = 'resigned', termination_date = ?, termination_reason = ? WHERE id = ?",
      [lastDay, r.reason.slice(0, 255), r.employee_id],
      conn,
    );
    await execute(
      "UPDATE contracts SET status = 'terminated', terminated_date = ?, termination_reason = 'Nghỉ việc' WHERE employee_id = ? AND status = 'active'",
      [lastDay, r.employee_id],
      conn,
    );
    await execute('UPDATE users SET is_active = 0 WHERE employee_id = ?', [r.employee_id], conn);
    await execute('UPDATE departments SET manager_id = NULL WHERE manager_id = ?', [r.employee_id], conn);
    await addJobHistory(
      {
        employee_id: r.employee_id,
        change_type: 'termination',
        effective_date: lastDay,
        from_department_id: emp.department_id,
        from_position_id: emp.position_id,
        old_salary: emp.base_salary,
        note: `Nghỉ việc theo đơn #${id}`,
        created_by: user.id,
      },
      conn,
    );
  });
}

export async function cancelResignation(id: number, user: SessionUser, scope: AccessScope): Promise<void> {
  const r = await getResignation(id);
  const isOwner = r.employee_id === user.employee_id;
  if (!isOwner && scope.kind !== 'all') throw new ForbiddenError();
  if (!['pending', 'approved'].includes(r.status)) throw new ConflictError('Không thể hủy đơn ở trạng thái hiện tại');
  await transaction(async (conn) => {
    await updateRow('resignation_requests', id, { status: 'cancelled' }, conn);
    await cancelApproval('resignation', id, conn);
  });
}
