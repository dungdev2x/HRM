import 'server-only';
import { generateMonthlyCode } from '@/lib/codes';
import { execute, insertRow, paginate, queryOne, transaction, WhereBuilder } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee } from '@/lib/notify';
import { can } from '@/lib/permissions';
import { getAccessScope, inScope, scopeCondition } from '@/lib/scope';
import type { ExpenseClaimWithNames, Paginated, SessionUser } from '@/types';
import type { ApprovalDecisionInput } from '@/lib/validation';
import type { ExpenseClaimInput, PayClaimInput } from '@/validations/finance';
import type { ApprovalDecisionResult } from '@/types/approval';
import { cancelApproval, decideApproval, startApproval } from './approval-engine.service';
import { createFinanceTransaction } from './finance.service';

const SELECT_CLAIM = `
  SELECT c.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name,
    cat.name AS category_name, u.full_name AS approver_name
  FROM expense_claims c
  JOIN employees e ON e.id = c.employee_id
  LEFT JOIN departments d ON d.id = e.department_id
  JOIN expense_categories cat ON cat.id = c.category_id
  LEFT JOIN users u ON u.id = c.approver_id`;

export interface ExpenseClaimFilter {
  status?: string;
  category_id?: string;
  from?: string;
  to?: string;
  search?: string;
}

export async function listExpenseClaims(
  user: SessionUser,
  filter: ExpenseClaimFilter,
  page: number,
  pageSize: number,
): Promise<Paginated<ExpenseClaimWithNames>> {
  const scope = await getAccessScope(user, 'finance');
  const w = new WhereBuilder();
  const sc = scopeCondition(scope, 'c.employee_id');
  if (sc.clause) w.raw(sc.clause, ...sc.params);
  w.add('c.status = ?', filter.status);
  w.add('c.category_id = ?', filter.category_id ? Number(filter.category_id) : undefined);
  w.add('c.expense_date >= ?', filter.from);
  w.add('c.expense_date <= ?', filter.to);
  w.like(['c.claim_no', 'c.title', 'e.full_name', 'e.employee_code'], filter.search);
  return paginate<ExpenseClaimWithNames>(
    `${SELECT_CLAIM} ${w.sql()} ORDER BY c.created_at DESC`,
    `SELECT COUNT(*) FROM expense_claims c JOIN employees e ON e.id = c.employee_id ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getExpenseClaim(id: number, user: SessionUser): Promise<ExpenseClaimWithNames> {
  const row = await queryOne<ExpenseClaimWithNames>(`${SELECT_CLAIM} WHERE c.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đề nghị thanh toán');
  const scope = await getAccessScope(user, 'finance');
  if (!inScope(scope, row.employee_id)) throw new ForbiddenError();
  return row;
}

export async function createExpenseClaim(input: ExpenseClaimInput, user: SessionUser): Promise<number> {
  const canManage = can(user.role, 'finance', 'manage');
  const employeeId = canManage && input.employee_id ? input.employee_id : user.employee_id;
  if (!employeeId) throw new AppError('Tài khoản chưa được liên kết hồ sơ nhân viên', 422);
  const claimNo = await generateMonthlyCode('EXP', 'expense_claims', 'claim_no');
  const id = await insertRow('expense_claims', {
    claim_no: claimNo,
    employee_id: employeeId,
    category_id: input.category_id,
    title: input.title,
    amount: input.amount,
    expense_date: input.expense_date,
    description: input.description,
    receipt_url: input.receipt_url,
    status: 'pending',
  });
  await startApproval('expense_claim', id, employeeId, { amount: input.amount });
  return id;
}

/** Lay de nghi khong kiem tra pham vi (nguoi duyet theo luong co the nam ngoai pham vi module) */
export async function getExpenseClaimById(id: number): Promise<ExpenseClaimWithNames> {
  const row = await queryOne<ExpenseClaimWithNames>(`${SELECT_CLAIM} WHERE c.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đề nghị thanh toán');
  return row;
}

/** Duyet theo luong nhieu cap (mac dinh: quan ly truc tiep -> ke toan) */
export async function decideExpenseClaim(id: number, input: ApprovalDecisionInput, user: SessionUser): Promise<ApprovalDecisionResult> {
  const claim = await getExpenseClaimById(id);
  if (claim.status !== 'pending') throw new AppError('Chỉ có thể duyệt đề nghị đang chờ duyệt', 409);
  const result = await transaction(async (conn) => {
    const r = await decideApproval('expense_claim', id, user, input.decision, input.reject_reason, conn);
    if (!r.final) return r;
    await execute(
      `UPDATE expense_claims SET status = ?, approver_id = ?, approved_at = NOW(), reject_reason = ? WHERE id = ?`,
      [r.status, user.id, r.status === 'rejected' ? input.reject_reason : null, id],
      conn,
    );
    return r;
  });
  if (result.final) {
    await notifyEmployee(claim.employee_id, {
      title: result.status === 'approved' ? 'Đề nghị thanh toán đã được duyệt' : 'Đề nghị thanh toán bị từ chối',
      message: `${claim.claim_no}: ${claim.title}${input.reject_reason ? ` - Lý do: ${input.reject_reason}` : ''}`,
      link: `/finance/expense-claims/${id}`,
      type: result.status === 'approved' ? 'success' : 'warning',
    });
  }
  return result;
}

export async function payExpenseClaim(id: number, input: PayClaimInput, user: SessionUser): Promise<void> {
  const claim = await getExpenseClaim(id, user);
  if (claim.status !== 'approved') throw new AppError('Chỉ có thể thanh toán đề nghị đã được duyệt', 409);
  await transaction(async (conn) => {
    await execute(`UPDATE expense_claims SET status = 'paid', paid_at = NOW(), payment_method = ? WHERE id = ?`, [input.payment_method, id], conn);
    const emp = await queryOne<{ department_id: number | null }>('SELECT department_id FROM employees WHERE id = ?', [claim.employee_id], conn);
    await createFinanceTransaction(
      {
        transaction_type: 'expense',
        amount: claim.amount,
        transaction_date: todayString(),
        category_id: claim.category_id,
        department_id: emp?.department_id ?? null,
        employee_id: claim.employee_id,
        payment_method: input.payment_method === 'cash' ? 'cash' : input.payment_method === 'bank_transfer' ? 'bank_transfer' : 'other',
        description: `Thanh toán ${claim.claim_no}: ${claim.title}`,
        reference_type: 'expense_claim',
        reference_id: id,
        created_by: user.id,
      },
      conn,
    );
  });
  await notifyEmployee(claim.employee_id, {
    title: 'Đề nghị thanh toán đã được chi trả',
    message: `${claim.claim_no}: ${claim.title}`,
    link: `/finance/expense-claims/${id}`,
    type: 'success',
  });
}

export async function deleteExpenseClaim(id: number, user: SessionUser): Promise<void> {
  const claim = await getExpenseClaim(id, user);
  if (claim.status !== 'pending') throw new AppError('Chỉ có thể xóa đề nghị đang chờ duyệt', 409);
  if (claim.employee_id !== user.employee_id && !can(user.role, 'finance', 'manage')) throw new ForbiddenError();
  await transaction(async (conn) => {
    await cancelApproval('expense_claim', id, conn);
    await execute('DELETE FROM expense_claims WHERE id = ?', [id], conn);
  });
}
