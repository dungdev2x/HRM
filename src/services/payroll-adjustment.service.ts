import 'server-only';
import { execute, insertRow, query, queryOne, updateRow } from '@/lib/db';
import { AppError, NotFoundError } from '@/lib/errors';
import type { SessionUser } from '@/types';
import type { PayrollAdjustment, PayrollAdjustmentWithNames } from '@/types/payroll';
import type { PayrollAdjustmentInput } from '@/validations/payroll';
import { assertEditable, calculatePeriod, getPeriod, type CalculationSummary } from './payroll.service';

/**
 * Dieu chinh luong thu cong (cong them / khau tru) theo tung nhan vien trong ky.
 * Du lieu nam o bang rieng nen duoc giu nguyen moi lan tinh lai luong.
 * Neu ky da tinh luong, he thong tu dong tinh lai sau moi thay doi.
 */

const SELECT_ADJUSTMENT = `
  SELECT a.*, e.employee_code, e.full_name AS employee_name, u.full_name AS creator_name
  FROM payroll_adjustments a
  JOIN employees e ON e.id = a.employee_id
  LEFT JOIN users u ON u.id = a.created_by`;

export interface AdjustmentChangeResult {
  id: number;
  /** Ket qua tinh lai (null neu ky chua tinh luong) */
  recalculated: CalculationSummary | null;
}

export async function listAdjustments(periodId: number, employeeId?: number): Promise<PayrollAdjustmentWithNames[]> {
  const params: number[] = [periodId];
  let where = 'WHERE a.payroll_period_id = ?';
  if (employeeId) {
    where += ' AND a.employee_id = ?';
    params.push(employeeId);
  }
  return query<PayrollAdjustmentWithNames>(`${SELECT_ADJUSTMENT} ${where} ORDER BY e.employee_code, a.id`, params);
}

async function getAdjustment(id: number): Promise<PayrollAdjustment> {
  const row = await queryOne<PayrollAdjustment>('SELECT * FROM payroll_adjustments WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Khoản điều chỉnh');
  return row;
}

/** Kiem tra ky cho phep sua; tra ve co can tinh lai hay khong */
async function prepare(periodId: number): Promise<boolean> {
  const period = await getPeriod(periodId);
  assertEditable(period);
  return period.status === 'calculated';
}

async function recalcIfNeeded(periodId: number, needed: boolean): Promise<CalculationSummary | null> {
  return needed ? calculatePeriod(periodId) : null;
}

async function assertEmployeeExists(employeeId: number): Promise<void> {
  const emp = await queryOne<{ id: number }>('SELECT id FROM employees WHERE id = ? AND deleted_at IS NULL', [employeeId]);
  if (!emp) throw new AppError('Nhân viên không tồn tại', 422, { employee_id: ['Nhân viên không tồn tại'] });
}

export async function createAdjustment(
  periodId: number,
  input: PayrollAdjustmentInput,
  user: SessionUser,
): Promise<AdjustmentChangeResult> {
  const needRecalc = await prepare(periodId);
  await assertEmployeeExists(input.employee_id);
  const id = await insertRow('payroll_adjustments', {
    ...input,
    // Khoan khau tru khong co khai niem chiu thue
    is_taxable: input.adjustment_type === 'earning' ? input.is_taxable : false,
    payroll_period_id: periodId,
    created_by: user.id,
  });
  return { id, recalculated: await recalcIfNeeded(periodId, needRecalc) };
}

export async function updateAdjustment(id: number, input: PayrollAdjustmentInput): Promise<AdjustmentChangeResult> {
  const current = await getAdjustment(id);
  const needRecalc = await prepare(current.payroll_period_id);
  await assertEmployeeExists(input.employee_id);
  await updateRow('payroll_adjustments', id, {
    ...input,
    is_taxable: input.adjustment_type === 'earning' ? input.is_taxable : false,
  });
  return { id, recalculated: await recalcIfNeeded(current.payroll_period_id, needRecalc) };
}

export async function deleteAdjustment(id: number): Promise<AdjustmentChangeResult> {
  const current = await getAdjustment(id);
  const needRecalc = await prepare(current.payroll_period_id);
  await execute('DELETE FROM payroll_adjustments WHERE id = ?', [id]);
  return { id, recalculated: await recalcIfNeeded(current.payroll_period_id, needRecalc) };
}
