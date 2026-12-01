import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { execute, getPool, insertRow, query, queryOne, transaction, updateRow, type Queryable } from '@/lib/db';
import { AppError, ConflictError, NotFoundError } from '@/lib/errors';
import type { SessionUser } from '@/types';
import type {
  BonusBatch,
  BonusBatchWithStats,
  BonusItemWithEmployee,
  BonusParams,
  CalculationAdjustment,
} from '@/types/payroll';
import type { BonusBatchInput, BonusBatchUpdateInput, BonusItemInput } from '@/validations/payroll';

/**
 * Dot thuong: luong thang 13, thuong KPI, hoa hong, thuong khac.
 * Dot da duyet va gan voi ky luong -> duoc cong vao phieu luong khi tinh luong ky do
 * (dong "cộng thêm" trong phieu, chiu thue theo co is_taxable cua tung dong).
 */

const SELECT_BATCH = `
  SELECT b.*, pp.code AS period_code, pp.status AS period_status, u.full_name AS approver_name,
    (SELECT COUNT(*) FROM bonus_items i WHERE i.bonus_batch_id = b.id) AS item_count,
    (SELECT COALESCE(SUM(i.amount), 0) FROM bonus_items i WHERE i.bonus_batch_id = b.id) AS total_amount
  FROM bonus_batches b
  LEFT JOIN payroll_periods pp ON pp.id = b.payroll_period_id
  LEFT JOIN users u ON u.id = b.approved_by`;

export async function listBonusBatches(year?: number): Promise<BonusBatchWithStats[]> {
  const rows = await query<BonusBatchWithStats>(
    `${SELECT_BATCH} ${year ? 'WHERE b.year = ?' : ''} ORDER BY b.year DESC, b.id DESC`,
    year ? [year] : [],
  );
  return rows.map((r) => ({ ...r, item_count: Number(r.item_count), total_amount: Number(r.total_amount) }));
}

export async function getBonusBatch(id: number): Promise<BonusBatchWithStats> {
  const row = await queryOne<BonusBatchWithStats>(`${SELECT_BATCH} WHERE b.id = ?`, [id]);
  if (!row) throw new NotFoundError('Đợt thưởng');
  return { ...row, item_count: Number(row.item_count), total_amount: Number(row.total_amount) };
}

export async function listBonusItems(batchId: number): Promise<BonusItemWithEmployee[]> {
  return query<BonusItemWithEmployee>(
    `SELECT i.*, e.employee_code, e.full_name AS employee_name, d.name AS department_name
     FROM bonus_items i JOIN employees e ON e.id = i.employee_id LEFT JOIN departments d ON d.id = e.department_id
     WHERE i.bonus_batch_id = ? ORDER BY e.employee_code`,
    [batchId],
  );
}

/** Ky luong chi tra phai con sua duoc (nhap / da tinh) */
async function assertPeriodEditable(periodId: number | null, conn: Queryable = getPool()): Promise<void> {
  if (!periodId) return;
  const p = await queryOne<{ status: string }>('SELECT status FROM payroll_periods WHERE id = ?', [periodId], conn);
  if (!p) throw new AppError('Kỳ lương không tồn tại', 422, { payroll_period_id: ['Kỳ lương không tồn tại'] });
  if (p.status !== 'draft' && p.status !== 'calculated') {
    throw new AppError('Kỳ lương đã duyệt / chi trả, không thể gắn thêm đợt thưởng', 422, {
      payroll_period_id: ['Chọn kỳ lương chưa duyệt'],
    });
  }
}

function assertDraft(batch: BonusBatch): void {
  if (batch.status !== 'draft') throw new ConflictError('Chỉ sửa được đợt thưởng ở trạng thái nháp');
}

// ------------------------------------------------------------
// Tinh tu dong
// ------------------------------------------------------------

interface GeneratedItem {
  employee_id: number;
  base_amount: number;
  factor: number;
  amount: number;
  is_taxable: boolean;
  note: string | null;
}

/** So thang lam viec trong nam: thang bat dau / ket thuc duoc tinh neu lam tu 15 ngay tro len */
export function monthsWorkedInYear(year: number, hireDate: string, terminationDate: string | null): number {
  const yStart = `${year}-01-01`;
  const yEnd = `${year}-12-31`;
  const start = hireDate > yStart ? hireDate : yStart;
  const end = terminationDate && terminationDate < yEnd ? terminationDate : yEnd;
  if (start > end) return 0;
  const sm = Number(start.slice(5, 7));
  const em = Number(end.slice(5, 7));
  const sd = Number(start.slice(8, 10));
  const ed = Number(end.slice(8, 10));
  const lastDayOfEndMonth = new Date(Date.UTC(year, em, 0)).getUTCDate();
  if (sm === em) return ed - sd + 1 >= 15 ? 1 : 0;
  let months = em - sm - 1; // cac thang tron o giua
  if (sd <= 16) months++; // thang bat dau: con >= 15 ngay
  if (ed >= 15 || ed === lastDayOfEndMonth) months++; // thang ket thuc: lam >= 15 ngay
  return Math.max(0, Math.min(12, months));
}

async function generateThirteenthMonth(year: number, params: BonusParams, conn: Queryable): Promise<GeneratedItem[]> {
  const minMonths = params.min_months ?? 1;
  const rows = await query<{ id: number; base_salary: number; hire_date: string; termination_date: string | null }>(
    `SELECT id, base_salary, hire_date, termination_date FROM employees
     WHERE deleted_at IS NULL AND hire_date <= ? AND (termination_date IS NULL OR termination_date >= ?)
       AND employment_type <> 'contractor'`,
    [`${year}-12-31`, `${year}-01-01`],
    conn,
  );
  const out: GeneratedItem[] = [];
  for (const r of rows) {
    const months = monthsWorkedInYear(year, r.hire_date.slice(0, 10), r.termination_date ? r.termination_date.slice(0, 10) : null);
    if (months < minMonths || months === 0) continue;
    const factor = Math.round((months / 12) * 10000) / 10000;
    out.push({
      employee_id: r.id,
      base_amount: Number(r.base_salary),
      factor,
      amount: Math.round(Number(r.base_salary) * factor),
      is_taxable: true,
      note: `${months}/12 tháng làm việc`,
    });
  }
  return out;
}

async function generateKpi(params: BonusParams, conn: Queryable): Promise<GeneratedItem[]> {
  if (!params.review_cycle_id) return [];
  const maxFactor = params.max_factor ?? 1.5;
  const rows = await query<{ id: number; base_salary: number; final_score: number | null; goal_score: number | null }>(
    `SELECT e.id, e.base_salary,
       (SELECT r.final_score FROM performance_reviews r WHERE r.review_cycle_id = ? AND r.employee_id = e.id) AS final_score,
       (SELECT CASE WHEN SUM(g.weight) > 0 THEN SUM(g.weight * LEAST(g.progress, 150)) / SUM(g.weight) ELSE AVG(LEAST(g.progress, 150)) END
          FROM performance_goals g WHERE g.review_cycle_id = ? AND g.employee_id = e.id AND g.status <> 'cancelled') AS goal_score
     FROM employees e
     WHERE e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')`,
    [params.review_cycle_id, params.review_cycle_id],
    conn,
  );
  const out: GeneratedItem[] = [];
  for (const r of rows) {
    const score = r.final_score !== null ? Number(r.final_score) : r.goal_score !== null ? Number(r.goal_score) : null;
    if (score === null) continue;
    const target = params.target_amount ?? Math.round((Number(r.base_salary) * (params.target_percent ?? 0)) / 100);
    if (target <= 0) continue;
    const factor = Math.round(Math.min(maxFactor, Math.max(0, score / 100)) * 10000) / 10000;
    out.push({
      employee_id: r.id,
      base_amount: target,
      factor,
      amount: Math.round(target * factor),
      is_taxable: true,
      note: `Mức đạt ${Math.round(score * 10) / 10}% (${r.final_score !== null ? 'điểm đánh giá' : 'tiến độ mục tiêu'})`,
    });
  }
  return out;
}

async function writeGeneratedItems(batchId: number, items: GeneratedItem[], conn: PoolConnection): Promise<void> {
  await execute('DELETE FROM bonus_items WHERE bonus_batch_id = ?', [batchId], conn);
  for (const it of items) await insertRow('bonus_items', { bonus_batch_id: batchId, ...it }, conn);
}

async function generateFor(batch: Pick<BonusBatch, 'bonus_type' | 'year' | 'params'>, conn: Queryable): Promise<GeneratedItem[] | null> {
  const params = batch.params ?? {};
  if (batch.bonus_type === 'thirteenth_month') return generateThirteenthMonth(batch.year, params, conn);
  if (batch.bonus_type === 'kpi') return generateKpi(params, conn);
  return null; // hoa hong / khac: nhap tay
}

// ------------------------------------------------------------
// CRUD dot thuong
// ------------------------------------------------------------

function paramsFrom(input: BonusBatchInput): BonusParams {
  const p: BonusParams = {};
  if (input.bonus_type === 'thirteenth_month') p.min_months = input.min_months ?? 1;
  if (input.bonus_type === 'kpi') {
    p.review_cycle_id = input.review_cycle_id ?? undefined;
    if (input.target_amount !== null) p.target_amount = input.target_amount;
    if (input.target_percent !== null) p.target_percent = input.target_percent;
    p.max_factor = input.max_factor ?? 1.5;
  }
  return p;
}

export async function createBonusBatch(input: BonusBatchInput, user: SessionUser): Promise<{ id: number; generated: number }> {
  await assertPeriodEditable(input.payroll_period_id);
  const params = paramsFrom(input);
  return transaction(async (conn) => {
    const id = await insertRow(
      'bonus_batches',
      {
        name: input.name,
        bonus_type: input.bonus_type,
        year: input.year,
        payroll_period_id: input.payroll_period_id,
        note: input.note,
        params: JSON.stringify(params),
        created_by: user.id,
      },
      conn,
    );
    const items = await generateFor({ bonus_type: input.bonus_type, year: input.year, params }, conn);
    if (items) await writeGeneratedItems(id, items, conn);
    return { id, generated: items?.length ?? 0 };
  });
}

/** Tinh lai danh sach thuong tu dong (xoa cac dong hien tai) */
export async function regenerateBonusItems(id: number): Promise<number> {
  const batch = await getBonusBatch(id);
  assertDraft(batch);
  return transaction(async (conn) => {
    const items = await generateFor(batch, conn);
    if (!items) throw new AppError('Loại thưởng này nhập tay, không tính tự động', 422);
    await writeGeneratedItems(id, items, conn);
    return items.length;
  });
}

export async function updateBonusBatch(id: number, input: BonusBatchUpdateInput): Promise<void> {
  const batch = await getBonusBatch(id);
  assertDraft(batch);
  await assertPeriodEditable(input.payroll_period_id);
  await updateRow('bonus_batches', id, { ...input });
}

export async function deleteBonusBatch(id: number): Promise<void> {
  const batch = await getBonusBatch(id);
  assertDraft(batch);
  await execute('DELETE FROM bonus_batches WHERE id = ?', [id]);
}

export async function approveBonusBatch(id: number, user: SessionUser): Promise<void> {
  const batch = await getBonusBatch(id);
  assertDraft(batch);
  if (batch.item_count === 0) throw new AppError('Đợt thưởng chưa có nhân viên nào', 422);
  await assertPeriodEditable(batch.payroll_period_id);
  await execute("UPDATE bonus_batches SET status = 'approved', approved_by = ?, approved_at = NOW() WHERE id = ?", [user.id, id]);
}

/** Huy duyet (chi khi ky luong chua duyet) */
export async function unapproveBonusBatch(id: number): Promise<void> {
  const batch = await getBonusBatch(id);
  if (batch.status !== 'approved') throw new ConflictError('Đợt thưởng không ở trạng thái đã duyệt');
  await assertPeriodEditable(batch.payroll_period_id);
  await execute("UPDATE bonus_batches SET status = 'draft', approved_by = NULL, approved_at = NULL WHERE id = ?", [id]);
}

// ------------------------------------------------------------
// Dong thuong
// ------------------------------------------------------------

/** Them hoac cap nhat dong thuong cua 1 nhan vien trong dot */
export async function upsertBonusItem(batchId: number, input: BonusItemInput): Promise<number> {
  const batch = await getBonusBatch(batchId);
  assertDraft(batch);
  const emp = await queryOne<{ id: number }>('SELECT id FROM employees WHERE id = ? AND deleted_at IS NULL', [input.employee_id]);
  if (!emp) throw new AppError('Nhân viên không tồn tại', 422, { employee_id: ['Nhân viên không tồn tại'] });
  const existing = await queryOne<{ id: number }>('SELECT id FROM bonus_items WHERE bonus_batch_id = ? AND employee_id = ?', [
    batchId,
    input.employee_id,
  ]);
  if (existing) {
    await updateRow('bonus_items', existing.id, { ...input });
    return existing.id;
  }
  return insertRow('bonus_items', { bonus_batch_id: batchId, ...input });
}

async function getItemBatch(itemId: number): Promise<BonusBatchWithStats> {
  const item = await queryOne<{ bonus_batch_id: number }>('SELECT bonus_batch_id FROM bonus_items WHERE id = ?', [itemId]);
  if (!item) throw new NotFoundError('Dòng thưởng');
  return getBonusBatch(item.bonus_batch_id);
}

export async function updateBonusItem(itemId: number, input: BonusItemInput): Promise<void> {
  assertDraft(await getItemBatch(itemId));
  await updateRow('bonus_items', itemId, { ...input });
}

export async function deleteBonusItem(itemId: number): Promise<void> {
  assertDraft(await getItemBatch(itemId));
  await execute('DELETE FROM bonus_items WHERE id = ?', [itemId]);
}

// ------------------------------------------------------------
// Tich hop tinh luong
// ------------------------------------------------------------

/** Cac dong thuong da duyet gan voi ky luong -> dua vao phieu luong nhu khoan cong them */
export async function approvedBonusLines(periodId: number, conn: Queryable = getPool()): Promise<Map<number, CalculationAdjustment[]>> {
  const rows = await query<{ employee_id: number; name: string; amount: number; is_taxable: boolean }>(
    `SELECT i.employee_id, b.name, i.amount, i.is_taxable
     FROM bonus_items i JOIN bonus_batches b ON b.id = i.bonus_batch_id
     WHERE b.payroll_period_id = ? AND b.status IN ('approved','paid') AND i.amount > 0
     ORDER BY b.id`,
    [periodId],
    conn,
  );
  const map = new Map<number, CalculationAdjustment[]>();
  for (const r of rows) {
    const list = map.get(r.employee_id) ?? [];
    list.push({ adjustment_type: 'earning', name: r.name, amount: Number(r.amount), is_taxable: Boolean(r.is_taxable) });
    map.set(r.employee_id, list);
  }
  return map;
}

/** Danh dau cac dot thuong cua ky da chi tra */
export async function markBonusesPaid(periodId: number, conn: Queryable = getPool()): Promise<void> {
  await execute("UPDATE bonus_batches SET status = 'paid' WHERE payroll_period_id = ? AND status = 'approved'", [periodId], conn);
}

/** Lua chon ky luong con sua duoc (de gan dot thuong) */
export async function editablePeriodOptions(): Promise<{ value: number; label: string }[]> {
  const rows = await query<{ id: number; name: string; status: string }>(
    "SELECT id, name, status FROM payroll_periods WHERE status IN ('draft','calculated') ORDER BY year DESC, month DESC",
  );
  return rows.map((r) => ({ value: r.id, label: r.name }));
}
