import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

/**
 * Du lieu mau mo rong luong:
 * - Thang bang luong cho cac chuc vu chinh (3 bac / ngach), gan bac phu hop cho nhan vien hien co
 * - Dot luong thang 13 (nhap) cua nam hien tai
 * - Cau hinh mau file chuyen khoan mac dinh
 */

interface GradeSeed {
  code: string;
  name: string;
  position: string;
  steps: number[];
}

const GRADES: GradeSeed[] = [
  { code: 'NV', name: 'Nhân viên', position: 'NVKD', steps: [9000000, 11000000, 13000000] },
  { code: 'CV', name: 'Chuyên viên', position: 'DEV', steps: [15000000, 22000000, 28000000] },
  { code: 'TP', name: 'Trưởng phòng', position: 'TPIT', steps: [30000000, 35000000, 45000000] },
];

export default async function seedPayrollExtensions(conn: Connection): Promise<void> {
  const year = new Date().getFullYear();
  const [positions] = await conn.query<RowDataPacket[]>('SELECT id, code FROM positions');
  const posId = (code: string): number | null => Number(positions.find((p) => p.code === code)?.id ?? 0) || null;

  for (const g of GRADES) {
    for (const [i, amount] of g.steps.entries()) {
      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO salary_grades (code, name, step, position_id, coefficient, base_amount, effective_from, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [g.code, g.name, i + 1, posId(g.position), Math.round((amount / 2340000) * 100) / 100, amount, `${year}-01-01`],
      );
      // Gan bac cho nhan vien co luong co ban dung bang muc cua bac
      await conn.query(
        'UPDATE employees SET salary_grade_id = ? WHERE base_salary = ? AND salary_grade_id IS NULL AND deleted_at IS NULL',
        [res.insertId, amount],
      );
    }
  }

  await conn.query(
    `INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, label, description)
     VALUES ('payroll.bank_file_format', 'vcb', 'string', 'payroll', 'Mẫu file chuyển khoản lương mặc định',
       'generic | vcb | tcb | bidv. Mẫu cột chỉ mang tính tham khảo, cần đối chiếu với mẫu của ngân hàng trước khi dùng.')
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
  );

  // Dot luong thang 13 o trang thai nhap (chua gan ky luong): tu tinh theo so thang lam viec trong nam
  const [batch] = await conn.query<ResultSetHeader>(
    `INSERT INTO bonus_batches (name, bonus_type, year, status, params, note)
     VALUES (?, 'thirteenth_month', ?, 'draft', ?, 'Dữ liệu mẫu: gắn với kỳ lương tháng 12 trước khi duyệt')`,
    [`Lương tháng 13 năm ${year}`, year, JSON.stringify({ min_months: 1 })],
  );
  const [emps] = await conn.query<RowDataPacket[]>(
    `SELECT id, base_salary, hire_date, termination_date FROM employees
     WHERE deleted_at IS NULL AND employment_type <> 'contractor' AND hire_date <= ?
       AND (termination_date IS NULL OR termination_date >= ?)`,
    [`${year}-12-31`, `${year}-01-01`],
  );
  for (const e of emps) {
    const hire = String(e.hire_date).slice(0, 10);
    const end = e.termination_date ? String(e.termination_date).slice(0, 10) : `${year}-12-31`;
    const startMonth = hire > `${year}-01-01` ? Number(hire.slice(5, 7)) + (Number(hire.slice(8, 10)) > 16 ? 1 : 0) : 1;
    const endMonth = end < `${year}-12-31` ? Number(end.slice(5, 7)) - (Number(end.slice(8, 10)) < 15 ? 1 : 0) : 12;
    const months = Math.max(0, Math.min(12, endMonth - startMonth + 1));
    if (months < 1) continue;
    const factor = Math.round((months / 12) * 10000) / 10000;
    await conn.query(
      'INSERT INTO bonus_items (bonus_batch_id, employee_id, base_amount, factor, amount, is_taxable, note) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [batch.insertId, e.id, Number(e.base_salary), factor, Math.round(Number(e.base_salary) * factor), `${months}/12 tháng làm việc`],
    );
  }
}
