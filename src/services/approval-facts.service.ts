import 'server-only';
import { getPool, query, queryOne, type Queryable } from '@/lib/db';
import { COMMON_FIELDS, REQUEST_FIELDS, type FieldOption, type OptionCatalog, type OptionSource } from '@/lib/approval-graph/fields';
import type { ApprovalFacts } from '@/lib/approval-graph/types';
import type { ApprovalAttributes, ApprovalRequestType } from '@/types/approval';

/**
 * Nap "du lieu don" (facts) de xet dieu kien trong so do luong duyet.
 * Moi cot tra ve co TEN TRUNG voi `key` trong bo dang ky truong (src/lib/approval-graph/fields.ts).
 */

/** Truong chung ve nguoi gui don (bang employees e) */
const COMMON_COLUMNS = `
  e.department_id, e.position_id, e.employment_type, e.status AS employee_status,
  TIMESTAMPDIFF(MONTH, e.hire_date, CURDATE()) AS seniority_months,
  (SELECT u.role FROM users u WHERE u.employee_id = e.id ORDER BY u.is_active DESC, u.id LIMIT 1) AS requester_role`;

/** SQL nap truong rieng theo loai don (t = bang don, e = nhan vien gui don) */
const REQUEST_SQL: Partial<Record<ApprovalRequestType, string>> = {
  leave: `SELECT t.total_days AS days, t.leave_type_id, lt.is_paid, DATEDIFF(t.start_date, DATE(t.created_at)) AS notice_days, ${COMMON_COLUMNS}
          FROM leave_requests t JOIN employees e ON e.id = t.employee_id LEFT JOIN leave_types lt ON lt.id = t.leave_type_id`,
  overtime: `SELECT t.hours, t.overtime_type, t.compensate_with_leave, ${COMMON_COLUMNS}
          FROM overtime_requests t JOIN employees e ON e.id = t.employee_id`,
  attendance_adjustment: `SELECT DATEDIFF(DATE(t.created_at), t.work_date) AS days_ago, ${COMMON_COLUMNS}
          FROM attendance_adjustments t JOIN employees e ON e.id = t.employee_id`,
  expense_claim: `SELECT t.amount, t.category_id, t.title, ${COMMON_COLUMNS}
          FROM expense_claims t JOIN employees e ON e.id = t.employee_id`,
  salary_advance: `SELECT t.amount, ROUND(t.amount * 100 / NULLIF(e.base_salary, 0), 2) AS salary_ratio, ${COMMON_COLUMNS}
          FROM salary_advances t JOIN employees e ON e.id = t.employee_id`,
  resignation: `SELECT DATEDIFF(t.expected_last_day, t.submitted_date) AS notice_days, ${COMMON_COLUMNS}
          FROM resignation_requests t JOIN employees e ON e.id = t.employee_id`,
  business_trip: `SELECT t.total_days AS days, t.estimated_cost, t.advance_amount, t.transport, t.destination, ${COMMON_COLUMNS}
          FROM business_trips t JOIN employees e ON e.id = t.employee_id`,
};

/** Giu lai dung cac truong da dang ky (tranh luu du lieu thua vao facts_snapshot) */
function pickRegistered(type: ApprovalRequestType, row: Record<string, unknown> | null): ApprovalFacts {
  const facts: ApprovalFacts = {};
  if (!row) return facts;
  for (const f of [...REQUEST_FIELDS[type], ...COMMON_FIELDS]) {
    const v = row[f.key];
    facts[f.key] = v === undefined || v === null ? null : typeof v === 'number' || typeof v === 'boolean' ? v : String(v);
  }
  return facts;
}

/**
 * Du lieu don tai thoi diem gui. Neu khong doc duoc ban ghi don (vd don nam trong transaction khac)
 * thi dung thong tin nguoi gui + thuoc tinh caller truyen vao (days / amount).
 */
export async function loadApprovalFacts(
  type: ApprovalRequestType,
  requestId: number,
  requesterEmployeeId: number,
  attrs: ApprovalAttributes = {},
  conn: Queryable = getPool(),
): Promise<ApprovalFacts> {
  const sql = REQUEST_SQL[type];
  let row = sql ? await queryOne<Record<string, unknown>>(`${sql} WHERE t.id = ?`, [requestId], conn).catch(() => null) : null;
  if (!row) {
    row = await queryOne<Record<string, unknown>>(`SELECT ${COMMON_COLUMNS} FROM employees e WHERE e.id = ?`, [requesterEmployeeId], conn);
  }
  const facts = pickRegistered(type, row);
  // Bo sung tu thuoc tinh cu (tuong thich caller): so ngay / so tien
  const has = (key: string): boolean => key in facts;
  if (attrs.days !== undefined && attrs.days !== null && has('days') && facts.days === null) facts.days = attrs.days;
  if (attrs.amount !== undefined && attrs.amount !== null) {
    if (has('amount') && facts.amount === null) facts.amount = attrs.amount;
    if (has('estimated_cost') && facts.estimated_cost === null) facts.estimated_cost = attrs.amount;
  }
  return facts;
}

// ------------------------------------------------------------------
// Danh muc lua chon cho trinh thiet ke
// ------------------------------------------------------------------

const CATALOG_SQL: Record<OptionSource, string> = {
  departments: 'SELECT CAST(id AS CHAR) AS value, name AS label FROM departments ORDER BY name',
  positions: 'SELECT CAST(id AS CHAR) AS value, name AS label FROM positions ORDER BY name',
  roles: 'SELECT code AS value, name AS label FROM roles ORDER BY is_system DESC, id',
  leave_types: 'SELECT CAST(id AS CHAR) AS value, name AS label FROM leave_types ORDER BY name',
  expense_categories: "SELECT CAST(id AS CHAR) AS value, name AS label FROM expense_categories WHERE category_type = 'expense' ORDER BY name",
};

/** Nap tat ca danh muc lua chon (dung chung cho moi loai don trong trinh thiet ke) */
export async function loadOptionCatalog(): Promise<OptionCatalog> {
  const entries = await Promise.all(
    (Object.keys(CATALOG_SQL) as OptionSource[]).map(async (src) => [src, await query<FieldOption>(CATALOG_SQL[src]).catch(() => [])] as const),
  );
  return Object.fromEntries(entries) as OptionCatalog;
}
