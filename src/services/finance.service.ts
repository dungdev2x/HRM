import 'server-only';
import { generateMonthlyCode } from '@/lib/codes';
import {
  deleteRow,
  getPool,
  insertRow,
  paginate,
  query,
  queryOne,
  queryScalar,
  updateRow,
  WhereBuilder,
  type Queryable,
} from '@/lib/db';
import { AppError, ConflictError, NotFoundError } from '@/lib/errors';
import type {
  CategoryType,
  DepartmentBudgetWithUsage,
  ExpenseCategory,
  FinanceOverview,
  FinanceSummary,
  FinanceTransactionWithNames,
  Paginated,
  PaymentMethod,
  SelectOption,
  TransactionReferenceType,
} from '@/types';
import type {
  DepartmentBudgetInput,
  ExpenseCategoryInput,
  FinanceTransactionInput,
} from '@/validations/finance';

/* ============================================================
 * Danh muc thu / chi
 * ============================================================ */

export async function listExpenseCategories(filter: { search?: string; category_type?: string } = {}): Promise<ExpenseCategory[]> {
  const w = new WhereBuilder();
  w.like(['code', 'name'], filter.search);
  w.add('category_type = ?', filter.category_type);
  return query<ExpenseCategory>(`SELECT * FROM expense_categories ${w.sql()} ORDER BY category_type DESC, name`, w.params);
}

export async function getExpenseCategory(id: number): Promise<ExpenseCategory> {
  const row = await queryOne<ExpenseCategory>('SELECT * FROM expense_categories WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Danh mục');
  return row;
}

export async function createExpenseCategory(input: ExpenseCategoryInput): Promise<number> {
  return insertRow('expense_categories', { ...input });
}

export async function updateExpenseCategory(id: number, input: ExpenseCategoryInput): Promise<void> {
  await getExpenseCategory(id);
  await updateRow('expense_categories', id, { ...input });
}

export async function deleteExpenseCategory(id: number): Promise<void> {
  await getExpenseCategory(id);
  const used = Number(
    (await queryScalar<number>(
      `SELECT (SELECT COUNT(*) FROM expense_claims WHERE category_id = ?) + (SELECT COUNT(*) FROM finance_transactions WHERE category_id = ?)`,
      [id, id],
    )) ?? 0,
  );
  if (used > 0) throw new ConflictError('Danh mục đã được sử dụng, hãy chuyển sang ngừng hoạt động thay vì xóa');
  await deleteRow('expense_categories', id);
}

export async function expenseCategoryOptions(type?: CategoryType): Promise<SelectOption[]> {
  const rows = await query<{ id: number; name: string; category_type: CategoryType }>(
    `SELECT id, name, category_type FROM expense_categories WHERE is_active = 1 ${type ? 'AND category_type = ?' : ''} ORDER BY name`,
    type ? [type] : [],
  );
  return rows.map((r) => ({ value: r.id, label: type ? r.name : `${r.category_type === 'income' ? '[Thu]' : '[Chi]'} ${r.name}` }));
}

/* ============================================================
 * So thu chi (finance_transactions)
 * ============================================================ */

/** Du lieu tao 1 giao dich thu/chi (dung chung cho cac module khac) */
export interface CreateFinanceTransactionInput {
  transaction_type: CategoryType;
  amount: number;
  transaction_date: string;
  category_id?: number | null;
  department_id?: number | null;
  employee_id?: number | null;
  payment_method?: PaymentMethod;
  description?: string | null;
  reference_type?: TransactionReferenceType;
  reference_id?: number | null;
  created_by?: number | null;
}

/**
 * Tao giao dich thu/chi, tu sinh so chung tu TXN-YYYYMM-0001.
 * Co the truyen connection de chay trong transaction cua module khac.
 */
export async function createFinanceTransaction(
  input: CreateFinanceTransactionInput,
  conn: Queryable = getPool(),
): Promise<number> {
  const transactionNo = await generateMonthlyCode('TXN', 'finance_transactions', 'transaction_no', conn);
  return insertRow(
    'finance_transactions',
    {
      transaction_no: transactionNo,
      transaction_type: input.transaction_type,
      category_id: input.category_id ?? null,
      department_id: input.department_id ?? null,
      employee_id: input.employee_id ?? null,
      amount: input.amount,
      transaction_date: input.transaction_date,
      payment_method: input.payment_method ?? 'bank_transfer',
      description: input.description ?? null,
      reference_type: input.reference_type ?? 'manual',
      reference_id: input.reference_id ?? null,
      created_by: input.created_by ?? null,
    },
    conn,
  );
}

export interface TransactionFilter {
  transaction_type?: string;
  category_id?: string;
  department_id?: string;
  reference_type?: string;
  from?: string;
  to?: string;
  search?: string;
}

/** Doc bo loc so thu chi tu query string */
export function transactionFilterFromParams(sp: URLSearchParams): TransactionFilter {
  const get = (k: string): string | undefined => sp.get(k) ?? undefined;
  return {
    transaction_type: get('transaction_type'),
    category_id: get('category_id'),
    department_id: get('department_id'),
    reference_type: get('reference_type'),
    from: get('from'),
    to: get('to'),
    search: get('search'),
  };
}

export interface TransactionTotals {
  total_income: number;
  total_expense: number;
  balance: number;
}

const SELECT_TRANSACTION = `
  SELECT t.*, c.name AS category_name, d.name AS department_name, e.full_name AS employee_name, u.full_name AS creator_name
  FROM finance_transactions t
  LEFT JOIN expense_categories c ON c.id = t.category_id
  LEFT JOIN departments d ON d.id = t.department_id
  LEFT JOIN employees e ON e.id = t.employee_id
  LEFT JOIN users u ON u.id = t.created_by`;

function transactionWhere(filter: TransactionFilter): WhereBuilder {
  const w = new WhereBuilder();
  w.add('t.transaction_type = ?', filter.transaction_type);
  w.add('t.category_id = ?', filter.category_id ? Number(filter.category_id) : undefined);
  w.add('t.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  w.add('t.reference_type = ?', filter.reference_type);
  w.add('t.transaction_date >= ?', filter.from);
  w.add('t.transaction_date <= ?', filter.to);
  w.like(['t.transaction_no', 't.description'], filter.search);
  return w;
}

export async function listTransactions(
  filter: TransactionFilter,
  page: number,
  pageSize: number,
): Promise<Paginated<FinanceTransactionWithNames> & { totals: TransactionTotals }> {
  const w = transactionWhere(filter);
  const [result, totals] = await Promise.all([
    paginate<FinanceTransactionWithNames>(
      `${SELECT_TRANSACTION} ${w.sql()} ORDER BY t.transaction_date DESC, t.id DESC`,
      `SELECT COUNT(*) FROM finance_transactions t ${w.sql()}`,
      w.params,
      page,
      pageSize,
    ),
    queryOne<{ total_income: number | null; total_expense: number | null }>(
      `SELECT SUM(CASE WHEN t.transaction_type = 'income' THEN t.amount ELSE 0 END) AS total_income,
              SUM(CASE WHEN t.transaction_type = 'expense' THEN t.amount ELSE 0 END) AS total_expense
       FROM finance_transactions t ${w.sql()}`,
      w.params,
    ),
  ]);
  const income = Number(totals?.total_income ?? 0);
  const expense = Number(totals?.total_expense ?? 0);
  return { ...result, totals: { total_income: income, total_expense: expense, balance: income - expense } };
}

/** Lay toan bo giao dich theo bo loc (dung cho xuat CSV) */
export async function listAllTransactions(filter: TransactionFilter): Promise<FinanceTransactionWithNames[]> {
  const w = transactionWhere(filter);
  return query<FinanceTransactionWithNames>(`${SELECT_TRANSACTION} ${w.sql()} ORDER BY t.transaction_date, t.id LIMIT 50000`, w.params);
}

export async function getTransaction(id: number): Promise<FinanceTransactionWithNames> {
  const row = await queryOne<FinanceTransactionWithNames>(`${SELECT_TRANSACTION} WHERE t.id = ?`, [id]);
  if (!row) throw new NotFoundError('Giao dịch');
  return row;
}

export async function createManualTransaction(input: FinanceTransactionInput, userId: number): Promise<number> {
  return createFinanceTransaction({ ...input, reference_type: 'manual', created_by: userId });
}

async function assertManual(id: number): Promise<void> {
  const tx = await getTransaction(id);
  if (tx.reference_type !== 'manual') {
    throw new AppError('Giao dịch được tạo tự động từ nghiệp vụ khác, không thể sửa/xóa trực tiếp', 409);
  }
}

export async function updateManualTransaction(id: number, input: FinanceTransactionInput): Promise<void> {
  await assertManual(id);
  await updateRow('finance_transactions', id, { ...input });
}

export async function deleteManualTransaction(id: number): Promise<void> {
  await assertManual(id);
  await deleteRow('finance_transactions', id);
}

/* ============================================================
 * Ngan sach phong ban
 * ============================================================ */

export interface BudgetFilter {
  year?: number;
  department_id?: string;
}

const SELECT_BUDGET = `
  SELECT b.*, d.name AS department_name, c.name AS category_name,
    COALESCE((
      SELECT SUM(t.amount) FROM finance_transactions t
      WHERE t.transaction_type = 'expense'
        AND t.department_id = b.department_id
        AND (b.category_id IS NULL OR t.category_id = b.category_id)
        AND YEAR(t.transaction_date) = b.year
        AND (b.month IS NULL OR MONTH(t.transaction_date) = b.month)
    ), 0) AS spent_amount
  FROM department_budgets b
  JOIN departments d ON d.id = b.department_id
  LEFT JOIN expense_categories c ON c.id = b.category_id`;

function withUsage(row: DepartmentBudgetWithUsage): DepartmentBudgetWithUsage {
  const spent = Number(row.spent_amount);
  const amount = Number(row.amount);
  return { ...row, spent_amount: spent, usage_percent: amount > 0 ? Math.round((spent / amount) * 1000) / 10 : 0 };
}

export async function listBudgets(filter: BudgetFilter): Promise<DepartmentBudgetWithUsage[]> {
  const w = new WhereBuilder();
  w.add('b.year = ?', filter.year);
  w.add('b.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  const rows = await query<DepartmentBudgetWithUsage>(
    `${SELECT_BUDGET} ${w.sql()} ORDER BY b.year DESC, d.name, b.month IS NULL DESC, b.month, c.name`,
    w.params,
  );
  return rows.map(withUsage);
}

export async function getBudget(id: number): Promise<DepartmentBudgetWithUsage> {
  const row = await queryOne<DepartmentBudgetWithUsage>(`${SELECT_BUDGET} WHERE b.id = ?`, [id]);
  if (!row) throw new NotFoundError('Ngân sách');
  return withUsage(row);
}

export async function createBudget(input: DepartmentBudgetInput): Promise<number> {
  return insertRow('department_budgets', { ...input });
}

export async function updateBudget(id: number, input: DepartmentBudgetInput): Promise<void> {
  await getBudget(id);
  await updateRow('department_budgets', id, { ...input });
}

export async function deleteBudget(id: number): Promise<void> {
  await getBudget(id);
  await deleteRow('department_budgets', id);
}

/* ============================================================
 * Tong hop tai chinh
 * ============================================================ */

export async function getFinanceSummary(year: number): Promise<FinanceSummary> {
  const [totals, byCategory, byMonthRows] = await Promise.all([
    queryOne<{ income: number | null; expense: number | null }>(
      `SELECT SUM(CASE WHEN transaction_type = 'income' THEN amount ELSE 0 END) AS income,
              SUM(CASE WHEN transaction_type = 'expense' THEN amount ELSE 0 END) AS expense
       FROM finance_transactions WHERE YEAR(transaction_date) = ?`,
      [year],
    ),
    query<{ category_name: string; transaction_type: CategoryType; total: number }>(
      `SELECT COALESCE(c.name, 'Chưa phân loại') AS category_name, t.transaction_type, SUM(t.amount) AS total
       FROM finance_transactions t LEFT JOIN expense_categories c ON c.id = t.category_id
       WHERE YEAR(t.transaction_date) = ?
       GROUP BY COALESCE(c.name, 'Chưa phân loại'), t.transaction_type
       ORDER BY total DESC`,
      [year],
    ),
    query<{ m: number; income: number | null; expense: number | null }>(
      `SELECT MONTH(transaction_date) AS m,
              SUM(CASE WHEN transaction_type = 'income' THEN amount ELSE 0 END) AS income,
              SUM(CASE WHEN transaction_type = 'expense' THEN amount ELSE 0 END) AS expense
       FROM finance_transactions WHERE YEAR(transaction_date) = ?
       GROUP BY MONTH(transaction_date)`,
      [year],
    ),
  ]);
  const monthMap = new Map(byMonthRows.map((r) => [Number(r.m), r]));
  const byMonth = Array.from({ length: 12 }, (_, i) => {
    const r = monthMap.get(i + 1);
    return {
      month: `${year}-${String(i + 1).padStart(2, '0')}`,
      income: Number(r?.income ?? 0),
      expense: Number(r?.expense ?? 0),
    };
  });
  const income = Number(totals?.income ?? 0);
  const expense = Number(totals?.expense ?? 0);
  return {
    total_income: income,
    total_expense: expense,
    balance: income - expense,
    by_category: byCategory.map((r) => ({ ...r, total: Number(r.total) })),
    by_month: byMonth,
  };
}

export async function getFinanceOverview(year: number): Promise<FinanceOverview> {
  const [summary, payroll, claims, advances, byDepartment] = await Promise.all([
    getFinanceSummary(year),
    queryScalar<number>(
      `SELECT COALESCE(SUM(amount), 0) FROM finance_transactions
       WHERE transaction_type = 'expense' AND reference_type = 'payroll' AND YEAR(transaction_date) = ?`,
      [year],
    ),
    queryOne<{ cnt: number; total: number | null }>(
      `SELECT COUNT(*) AS cnt, SUM(amount) AS total FROM expense_claims WHERE status = 'pending'`,
    ),
    queryScalar<number>(`SELECT COUNT(*) FROM salary_advances WHERE status = 'pending'`),
    query<{ department_name: string; total: number }>(
      `SELECT COALESCE(d.name, 'Không gắn phòng ban') AS department_name, SUM(t.amount) AS total
       FROM finance_transactions t LEFT JOIN departments d ON d.id = t.department_id
       WHERE t.transaction_type = 'expense' AND YEAR(t.transaction_date) = ?
       GROUP BY COALESCE(d.name, 'Không gắn phòng ban')
       ORDER BY total DESC`,
      [year],
    ),
  ]);
  return {
    ...summary,
    year,
    payroll_expense: Number(payroll ?? 0),
    pending_claims_count: Number(claims?.cnt ?? 0),
    pending_claims_amount: Number(claims?.total ?? 0),
    pending_advances_count: Number(advances ?? 0),
    by_department: byDepartment.map((r) => ({ ...r, total: Number(r.total) })),
  };
}
