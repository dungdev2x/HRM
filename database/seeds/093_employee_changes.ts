/**
 * Du lieu mau "Ho so theo thoi gian": quyet dinh nhan su da hieu luc, dang cho hieu luc va da huy.
 *
 * - NV0007 Dang Quoc Huy: 2 lan dieu chinh luong (da hieu luc) + quyet dinh bo nhiem Truong nhom phat trien
 *   hieu luc 01/01 nam sau (dang cho).
 * - NV0013 Trinh Minh Son: dieu chinh luong, dieu chuyen Kinh doanh -> Marketing (da hieu luc),
 *   1 quyet dinh dieu chuyen da huy, 1 quyet dinh tang luong dang cho hieu luc.
 *
 * Ho so employees hien tai giu nguyen (la trang thai hom nay); dong "tiep nhan" duoc chinh ve gia tri luc vao lam
 * de dong thoi gian va so do to chuc theo ngay khop voi cac quyet dinh.
 */
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

type Changes = Record<string, { from: number | string | null; to: number | string | null }>;

interface SeedDecision {
  type: 'promotion' | 'transfer' | 'salary_adjustment' | 'manager_change' | 'employment_change' | 'other';
  /** Loai qua trinh cong tac tuong ung (dong lien ket) */
  jobType: 'promotion' | 'transfer' | 'salary_change' | 'other';
  no: string;
  signed: string;
  effective: string;
  status: 'scheduled' | 'applied' | 'cancelled';
  changes: Changes;
  note: string;
  cancelReason?: string;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function isoDays(n: number): string {
  const d = new Date(Date.now() + n * 86400000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Ngay 1 cua thang, cach thang hien tai `months` thang */
function firstOfMonth(months: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + months, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

export default async function seedEmployeeChanges(conn: Connection): Promise<void> {
  const [[existing]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM employee_changes');
  if (Number(existing.n) > 0) return;

  const [emps] = await conn.query<RowDataPacket[]>(
    'SELECT id, employee_code, department_id, position_id, manager_id, base_salary, insurance_salary FROM employees',
  );
  const [depts] = await conn.query<RowDataPacket[]>('SELECT id, code, name FROM departments');
  const [positions] = await conn.query<RowDataPacket[]>('SELECT id, code FROM positions');
  const [[hr]] = await conn.query<RowDataPacket[]>("SELECT id FROM users WHERE role = 'hr' ORDER BY id LIMIT 1");
  const createdBy: number | null = hr ? Number(hr.id) : null;

  const emp = (code: string) => emps.find((e) => e.employee_code === code);
  const deptId = (name: string): number | null => Number(depts.find((d) => d.name === name)?.id ?? 0) || null;
  const posId = (code: string): number | null => Number(positions.find((p) => p.code === code)?.id ?? 0) || null;

  // Chuc vu moi cho quyet dinh bo nhiem (neu chua co)
  const itDept = deptId('Công nghệ thông tin');
  if (!posId('TNPT') && itDept) {
    const [r] = await conn.query<ResultSetHeader>(
      `INSERT INTO positions (code, name, department_id, level, min_salary, max_salary, description, is_active)
       VALUES ('TNPT', 'Trưởng nhóm phát triển', ?, 3, 28000000, 45000000, 'Phụ trách nhóm lập trình viên, báo cáo Trưởng phòng CNTT', 1)`,
      [itDept],
    );
    positions.push({ id: r.insertId, code: 'TNPT' } as RowDataPacket);
  }

  const nextYear = new Date().getFullYear() + 1;

  async function seedFor(code: string, initial: { department_id?: number | null; position_id?: number | null; salary: number }, list: SeedDecision[]) {
    const e = emp(code);
    if (!e) return;
    // Dong "tiep nhan" ghi gia tri luc vao lam (truoc cac quyet dinh)
    await conn.query(
      `UPDATE employee_job_histories SET to_department_id = ?, to_position_id = ?, new_salary = ?
       WHERE employee_id = ? AND change_type = 'hire' AND employee_change_id IS NULL`,
      [initial.department_id ?? e.department_id, initial.position_id ?? e.position_id, initial.salary, e.id],
    );
    for (const d of list) {
      const [r] = await conn.query<ResultSetHeader>(
        `INSERT INTO employee_changes (employee_id, change_type, decision_no, decision_date, effective_date, changes, status, note,
           created_by, applied_at, cancelled_by, cancelled_at, cancel_reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          e.id,
          d.type,
          d.no,
          d.signed,
          d.effective,
          JSON.stringify(d.changes),
          d.status,
          d.note,
          createdBy,
          d.status === 'applied' ? `${d.effective} 01:00:00` : null,
          d.status === 'cancelled' ? createdBy : null,
          d.status === 'cancelled' ? `${d.signed} 15:00:00` : null,
          d.cancelReason ?? null,
        ],
      );
      if (d.status !== 'applied') continue;
      // Dong qua trinh cong tac lien ket (giong khi he thong ap dung quyet dinh)
      const c = d.changes;
      const dept = c.department_id ?? { from: null, to: null };
      const pos = c.position_id ?? { from: null, to: null };
      const sal = c.base_salary ?? { from: null, to: null };
      await conn.query(
        `INSERT INTO employee_job_histories (employee_id, employee_change_id, change_type, effective_date, decision_no,
           from_department_id, to_department_id, from_position_id, to_position_id, old_salary, new_salary, note, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [e.id, r.insertId, d.jobType, d.effective, d.no, dept.from, dept.to, pos.from, pos.to, sal.from, sal.to, d.note, createdBy],
      );
    }
  }

  // NV0007: vao lam 2021 voi luong 22tr -> 25tr (07/2022) -> 28tr (01/2024) -> bo nhiem Truong nhom 32tr (01/01 nam sau)
  const huy = emp('NV0007');
  if (huy) {
    await seedFor('NV0007', { salary: 22_000_000 }, [
      {
        type: 'salary_adjustment',
        jobType: 'salary_change',
        no: '045/2022/QĐ-NS',
        signed: '2022-06-20',
        effective: '2022-07-01',
        status: 'applied',
        changes: { base_salary: { from: 22_000_000, to: 25_000_000 }, insurance_salary: { from: 22_000_000, to: 25_000_000 } },
        note: 'Điều chỉnh lương sau đánh giá năm 2022',
      },
      {
        type: 'salary_adjustment',
        jobType: 'salary_change',
        no: '008/2024/QĐ-NS',
        signed: '2023-12-22',
        effective: '2024-01-01',
        status: 'applied',
        changes: { base_salary: { from: 25_000_000, to: 28_000_000 }, insurance_salary: { from: 25_000_000, to: Number(huy.insurance_salary ?? 28_000_000) } },
        note: 'Điều chỉnh lương định kỳ năm 2024',
      },
      {
        type: 'promotion',
        jobType: 'promotion',
        no: `012/${nextYear - 1}/QĐ-GĐ`,
        signed: isoDays(-3),
        effective: `${nextYear}-01-01`,
        status: 'scheduled',
        changes: {
          position_id: { from: Number(huy.position_id), to: posId('TNPT') },
          base_salary: { from: Number(huy.base_salary), to: 32_000_000 },
          insurance_salary: { from: huy.insurance_salary === null ? null : Number(huy.insurance_salary), to: 32_000_000 },
        },
        note: 'Bổ nhiệm Trưởng nhóm phát triển, phụ trách nhóm lập trình hệ thống nội bộ',
      },
    ]);
  }

  // NV0013: vao Kinh doanh 2021 (12tr) -> 13tr (09/2022) -> dieu chuyen Marketing 15tr (04/2023) -> tang luong 17tr (dang cho)
  const son = emp('NV0013');
  const sales = deptId('Kinh doanh');
  const marketing = deptId('Marketing');
  if (son && sales && marketing) {
    await seedFor('NV0013', { department_id: sales, position_id: posId('NVKD'), salary: 12_000_000 }, [
      {
        type: 'salary_adjustment',
        jobType: 'salary_change',
        no: '061/2022/QĐ-NS',
        signed: '2022-08-25',
        effective: '2022-09-01',
        status: 'applied',
        changes: { base_salary: { from: 12_000_000, to: 13_000_000 } },
        note: 'Hoàn thành chỉ tiêu doanh số 6 tháng đầu năm',
      },
      {
        type: 'transfer',
        jobType: 'transfer',
        no: '019/2023/QĐ-GĐ',
        signed: '2023-03-20',
        effective: '2023-04-01',
        status: 'applied',
        changes: {
          department_id: { from: sales, to: marketing },
          position_id: { from: posId('NVKD'), to: posId('NVMKT') },
          base_salary: { from: 13_000_000, to: 15_000_000 },
        },
        note: 'Điều chuyển sang phòng Marketing theo đề xuất của trưởng phòng Kinh doanh',
      },
      {
        type: 'transfer',
        jobType: 'transfer',
        no: '077/2026/QĐ-GĐ',
        signed: isoDays(-20),
        effective: firstOfMonth(1),
        status: 'cancelled',
        changes: { department_id: { from: marketing, to: sales } },
        note: 'Hỗ trợ phòng Kinh doanh mùa cao điểm cuối năm',
        cancelReason: 'Phòng Kinh doanh đã tuyển đủ nhân sự',
      },
      {
        type: 'salary_adjustment',
        jobType: 'salary_change',
        no: `015/${nextYear - 1}/QĐ-NS`,
        signed: isoDays(-2),
        effective: firstOfMonth(2),
        status: 'scheduled',
        changes: { base_salary: { from: Number(son.base_salary), to: 17_000_000 } },
        note: 'Điều chỉnh lương sau đánh giá hiệu suất năm',
      },
    ]);
  }
}
