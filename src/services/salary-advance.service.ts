import 'server-only';
import { execute, insertRow, paginate, queryOne, queryScalar, transaction, WhereBuilder } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { formatCurrency, todayString } from '@/lib/format';
import { notifyEmployee, notifyRoles } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { getAccessScope, inScope, scopeCondition } from '@/lib/scope';
import type { Paginated, SalaryAdvanceWithNames, SessionUser } from '@/types';
import type { ApprovalDecisionInput } from '@/lib/validation';
import type { SalaryAdvanceInput } from '@/validations/finance';
import type { ApprovalDecisionResult } from '@/types/approval';
import { cancelApproval, decideApproval, startApproval } from './approval-engine.service';
import { createFinanceTransaction } from './finance.service';

/** Ty le tam ung toi da mac dinh (% luong co ban) neu chua cau hinh */
export const DEFAULT_MAX_ADVANCE_PERCENT = 50;

const SELECT_ADVANCE = `
  SELECT a.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
    u.full_name AS approver_name, p.code AS period_code
  FROM salary_advances a
  JOIN employees e ON e.id = a.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  LEFT JOIN users u ON u.id = a.approver_id
  LEFT JOIN payroll_periods p ON p.id = a.deducted_period_id`;

export interface SalaryAdvanceFilter {
  status?: string;
  from?: string;
  to?: string;
  search?: string;
}

/** Doc ty le tam ung toi da tu system_settings (key finance.max_advance_percent) */
export async function getMaxAdvancePercent(): Promise<number> {
  const value = await queryScalar<string>("SELECT setting_value FROM system_settings WHERE setting_key = 'finance.max_advance_percent'");
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MAX_ADVANCE_PERCENT;
}

export async function listSalaryAdvances(
  user: SessionUser,
  filter: SalaryAdvanceFilter,
  page: number,
  pageSize: number,
): Promise<Paginated<SalaryAdvanceWithNames>> {
  const scope = await getAccessScope(user, 'finance');
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'a.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('a.status = ?', filter.status);
  w.add('a.request_date >= ?', filter.from);
  w.add('a.request_date <= ?', filter.to);
  w.like(['e.full_name', 'e.employee_code', 'a.reason'], filter.search);
  return paginate<SalaryAdvanceWithNames>(
    `${SELECT_ADVANCE} ${w.sql()} ORDER BY a.created_at DESC`,
    `SELECT COUNT(*) FROM salary_advances a JOIN employees e ON e.id = a.employee_id ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getSalaryAdvance(id: number, user: SessionUser): Promise<SalaryAdvanceWithNames> {
  const row = await queryOne<SalaryAdvanceWithNames>(`${SELECT_ADVANCE} WHERE a.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đề nghị tạm ứng');
  const scope = await getAccessScope(user, 'finance');
  if (!inScope(scope, row.employee_id)) throw new ForbiddenError();
  return row;
}

export async function createSalaryAdvance(input: SalaryAdvanceInput, user: SessionUser): Promise<number> {
  const canManage = can(user.role, 'finance', 'manage');
  const employeeId = canManage && input.employee_id ? input.employee_id : user.employee_id;
  if (!employeeId) throw new AppError('Tài khoản chưa được liên kết hồ sơ nhân viên', 422);

  const employee = await queryOne<{ base_salary: number; full_name: string }>(
    'SELECT base_salary, full_name FROM employees WHERE id = ? AND deleted_at IS NULL',
    [employeeId],
  );
  if (!employee) throw new NotFoundError('Nhân viên');

  const percent = await getMaxAdvancePercent();
  const maxAmount = Math.floor((Number(employee.base_salary) * percent) / 100);
  if (input.amount > maxAmount) {
    throw new AppError('Số tiền tạm ứng vượt hạn mức', 422, {
      amount: [`Tối đa ${percent}% lương cơ bản (${formatCurrency(maxAmount)})`],
    });
  }

  const pending = Number(
    (await queryScalar<number>(
      `SELECT COUNT(*) FROM salary_advances
       WHERE employee_id = ? AND status = 'pending' AND YEAR(request_date) = YEAR(?) AND MONTH(request_date) = MONTH(?)`,
      [employeeId, input.request_date, input.request_date],
    )) ?? 0,
  );
  if (pending > 0) throw new AppError('Đã có đề nghị tạm ứng đang chờ duyệt trong tháng này', 409);

  const id = await insertRow('salary_advances', {
    employee_id: employeeId,
    amount: input.amount,
    request_date: input.request_date,
    reason: input.reason,
    status: 'pending',
  });
  await startApproval('salary_advance', id, employeeId, { amount: input.amount });
  return id;
}

/** Duyet theo luong nhieu cap (mac dinh: ke toan); duyet xong moi ghi phieu chi */
export async function decideSalaryAdvance(id: number, input: ApprovalDecisionInput, user: SessionUser): Promise<ApprovalDecisionResult> {
  const advance = await queryOne<SalaryAdvanceWithNames>(`${SELECT_ADVANCE} WHERE a.id = ?`, [id]);
  if (!advance) throw new NotFoundError('Đề nghị tạm ứng');
  if (advance.status !== 'pending') throw new AppError('Chỉ có thể duyệt đề nghị đang chờ duyệt', 409);

  const result = await transaction(async (conn) => {
    const r = await decideApproval('salary_advance', id, user, input.decision, input.reject_reason, conn);
    if (!r.final) return r;
    await execute(
      `UPDATE salary_advances SET status = ?, approver_id = ?, approved_at = NOW(), reject_reason = ? WHERE id = ?`,
      [r.status, user.id, r.status === 'rejected' ? input.reject_reason : null, id],
      conn,
    );
    if (r.status === 'approved') {
      const emp = await queryOne<{ department_id: number | null }>('SELECT department_id FROM employees WHERE id = ?', [advance.employee_id], conn);
      await createFinanceTransaction(
        {
          transaction_type: 'expense',
          amount: advance.amount,
          transaction_date: todayString(),
          department_id: emp?.department_id ?? null,
          employee_id: advance.employee_id,
          payment_method: 'bank_transfer',
          description: `Tạm ứng lương cho ${advance.employee_name} (${advance.employee_code})`,
          reference_type: 'salary_advance',
          reference_id: id,
          created_by: user.id,
        },
        conn,
      );
    }
    return r;
  });

  if (result.final) {
    await notifyEmployee(advance.employee_id, {
      title: result.status === 'approved' ? 'Đề nghị tạm ứng đã được duyệt' : 'Đề nghị tạm ứng bị từ chối',
      message: `${formatCurrency(advance.amount)}${input.reject_reason ? ` - Lý do: ${input.reject_reason}` : ''}`,
      link: '/finance/advances',
      type: result.status === 'approved' ? 'success' : 'warning',
    });
  }
  return result;
}

export async function deleteSalaryAdvance(id: number, user: SessionUser): Promise<void> {
  const advance = await getSalaryAdvance(id, user);
  if (advance.status !== 'pending') throw new AppError('Chỉ có thể xóa đề nghị đang chờ duyệt', 409);
  if (advance.employee_id !== user.employee_id && !can(user.role, 'finance', 'manage')) throw new ForbiddenError();
  await transaction(async (conn) => {
    await cancelApproval('salary_advance', id, conn);
    await execute('DELETE FROM salary_advances WHERE id = ?', [id], conn);
  });
}
