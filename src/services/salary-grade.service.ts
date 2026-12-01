import 'server-only';
import { execute, insertRow, query, queryOne, transaction, updateRow } from '@/lib/db';
import { ConflictError, NotFoundError } from '@/lib/errors';
import type { SessionUser } from '@/types';
import type { SalaryGradeGroup, SalaryGradeWithStats } from '@/types/payroll';
import type { ApplySalaryGradeInput, SalaryGradeInput } from '@/validations/payroll';

/**
 * Thang bang luong: moi ngach (code) gom nhieu bac (step), moi bac co muc luong co ban.
 * Ap dung bac cho nhan vien -> cap nhat employees.salary_grade_id + base_salary va ghi qua trinh cong tac.
 */

const SELECT_GRADE = `
  SELECT g.*, p.name AS position_name,
    (SELECT COUNT(*) FROM employees e WHERE e.salary_grade_id = g.id AND e.deleted_at IS NULL
       AND e.status NOT IN ('resigned','terminated')) AS employee_count
  FROM salary_grades g LEFT JOIN positions p ON p.id = g.position_id`;

export async function listSalaryGrades(): Promise<SalaryGradeWithStats[]> {
  return query<SalaryGradeWithStats>(`${SELECT_GRADE} ORDER BY g.code, g.step`);
}

/** Gom cac bac theo ngach */
export async function listSalaryGradeGroups(): Promise<SalaryGradeGroup[]> {
  const rows = await listSalaryGrades();
  const groups = new Map<string, SalaryGradeGroup>();
  for (const r of rows) {
    const g = groups.get(r.code) ?? { code: r.code, name: r.name, position_name: r.position_name, steps: [] };
    g.steps.push({ ...r, employee_count: Number(r.employee_count) });
    groups.set(r.code, g);
  }
  return Array.from(groups.values());
}

export async function getSalaryGrade(id: number): Promise<SalaryGradeWithStats> {
  const row = await queryOne<SalaryGradeWithStats>(`${SELECT_GRADE} WHERE g.id = ?`, [id]);
  if (!row) throw new NotFoundError('Bậc lương');
  return row;
}

/** Lua chon bac luong cho o select */
export async function salaryGradeOptions(): Promise<{ value: number; label: string }[]> {
  const rows = await query<{ id: number; code: string; name: string; step: number; base_amount: number }>(
    'SELECT id, code, name, step, base_amount FROM salary_grades WHERE is_active = 1 ORDER BY code, step',
  );
  const nf = new Intl.NumberFormat('vi-VN');
  return rows.map((r) => ({ value: r.id, label: `${r.code} - ${r.name} · Bậc ${r.step} (${nf.format(Number(r.base_amount))} ₫)` }));
}

function gradeRow(input: SalaryGradeInput): Record<string, unknown> {
  const { sync_employees: _sync, ...rest } = input;
  void _sync;
  return rest;
}

export async function createSalaryGrade(input: SalaryGradeInput): Promise<number> {
  const exists = await queryOne<{ id: number }>('SELECT id FROM salary_grades WHERE code = ? AND step = ?', [input.code, input.step]);
  if (exists) throw new ConflictError(`Ngạch ${input.code} đã có bậc ${input.step}`);
  // Dong bo ten ngach cho cac bac cung ma
  await execute('UPDATE salary_grades SET name = ? WHERE code = ?', [input.name, input.code]);
  return insertRow('salary_grades', gradeRow(input));
}

/**
 * Cap nhat bac luong. Neu sync_employees = true va muc luong thay doi, cap nhat luong co ban cho nhan vien
 * dang huong bac nay va ghi qua trinh cong tac (dieu chinh luong).
 */
export async function updateSalaryGrade(id: number, input: SalaryGradeInput, user: SessionUser): Promise<number> {
  const current = await getSalaryGrade(id);
  return transaction(async (conn) => {
    await updateRow('salary_grades', id, gradeRow(input), conn);
    await execute('UPDATE salary_grades SET name = ? WHERE code = ?', [input.name, input.code], conn);
    if (!input.sync_employees || Number(current.base_amount) === input.base_amount) return 0;
    const employees = await query<{ id: number; base_salary: number; department_id: number | null; position_id: number | null }>(
      `SELECT id, base_salary, department_id, position_id FROM employees
       WHERE salary_grade_id = ? AND deleted_at IS NULL AND status NOT IN ('resigned','terminated')`,
      [id],
      conn,
    );
    for (const e of employees) {
      await execute('UPDATE employees SET base_salary = ? WHERE id = ?', [input.base_amount, e.id], conn);
      await insertRow(
        'employee_job_histories',
        {
          employee_id: e.id,
          change_type: 'salary_change',
          effective_date: input.effective_from,
          from_department_id: e.department_id,
          to_department_id: e.department_id,
          from_position_id: e.position_id,
          to_position_id: e.position_id,
          old_salary: e.base_salary,
          new_salary: input.base_amount,
          note: `Điều chỉnh mức lương ngạch ${input.code} bậc ${input.step}`,
          created_by: user.id,
        },
        conn,
      );
    }
    return employees.length;
  });
}

export async function deleteSalaryGrade(id: number): Promise<void> {
  const grade = await getSalaryGrade(id);
  if (Number(grade.employee_count) > 0) throw new ConflictError(`Bậc lương đang áp dụng cho ${grade.employee_count} nhân viên, không thể xóa`);
  await execute('DELETE FROM salary_grades WHERE id = ?', [id]);
}

/** Ap dung bac luong cho 1 nhan vien */
export async function applySalaryGrade(id: number, input: ApplySalaryGradeInput, user: SessionUser): Promise<void> {
  const grade = await getSalaryGrade(id);
  if (!grade.is_active) throw new ConflictError('Bậc lương đã ngừng sử dụng');
  const emp = await queryOne<{
    id: number;
    base_salary: number;
    department_id: number | null;
    position_id: number | null;
    salary_grade_id: number | null;
  }>('SELECT id, base_salary, department_id, position_id, salary_grade_id FROM employees WHERE id = ? AND deleted_at IS NULL', [
    input.employee_id,
  ]);
  if (!emp) throw new NotFoundError('Nhân viên');
  await transaction(async (conn) => {
    await execute('UPDATE employees SET salary_grade_id = ?, base_salary = ? WHERE id = ?', [id, grade.base_amount, emp.id], conn);
    await insertRow(
      'employee_job_histories',
      {
        employee_id: emp.id,
        change_type: 'salary_change',
        effective_date: input.effective_date,
        decision_no: input.decision_no,
        from_department_id: emp.department_id,
        to_department_id: emp.department_id,
        from_position_id: emp.position_id,
        to_position_id: emp.position_id,
        old_salary: emp.base_salary,
        new_salary: grade.base_amount,
        note: input.note ?? `Áp dụng ngạch ${grade.code} bậc ${grade.step}`,
        created_by: user.id,
      },
      conn,
    );
  });
}

/** Nhan vien dang huong cac bac luong (de hien thi trong trang thang bang luong) */
export async function listGradeEmployees(): Promise<
  { salary_grade_id: number; employee_id: number; employee_code: string; full_name: string; base_salary: number }[]
> {
  return query(
    `SELECT e.salary_grade_id, e.id AS employee_id, e.employee_code, e.full_name, e.base_salary
     FROM employees e WHERE e.salary_grade_id IS NOT NULL AND e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')
     ORDER BY e.full_name`,
  );
}
