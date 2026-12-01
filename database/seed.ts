/**
 * Tao du lieu mau cho HRM.
 *   npm run db:seed          -> chi chay khi CSDL chua co nguoi dung
 *   npm run db:fresh && npm run db:seed -> lam moi toan bo
 */
import bcrypt from 'bcryptjs';
import type { Connection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { DEFAULT_SETTINGS } from '../src/config/default-settings';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createConnection } from './connection';

type Row = Record<string, string | number | boolean | null>;

async function insert(conn: Connection, table: string, row: Row): Promise<number> {
  const cols = Object.keys(row);
  const [res] = await conn.query<ResultSetHeader>(
    `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
    cols.map((c) => row[c]),
  );
  return res.insertId;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface SeedEmployee {
  code: string;
  name: string;
  gender: 'male' | 'female';
  dob: string;
  dept: string;
  pos: string;
  hire: string;
  salary: number;
  status: 'active' | 'probation' | 'resigned';
  /** Ngay nghi viec (chi voi status resigned) */
  terminated?: string;
  email: string;
  /** Cong tac vien: khong dong BH, khau tru thue 10% */
  contractor?: boolean;
}

const DEPARTMENTS: { code: string; name: string; parent?: string; location: string }[] = [
  { code: 'BGD', name: 'Ban Giám đốc', location: 'Tầng 10' },
  { code: 'HCNS', name: 'Hành chính - Nhân sự', parent: 'BGD', location: 'Tầng 9' },
  { code: 'KT', name: 'Kế toán - Tài chính', parent: 'BGD', location: 'Tầng 9' },
  { code: 'IT', name: 'Công nghệ thông tin', parent: 'BGD', location: 'Tầng 8' },
  { code: 'KD', name: 'Kinh doanh', parent: 'BGD', location: 'Tầng 7' },
  { code: 'MKT', name: 'Marketing', parent: 'KD', location: 'Tầng 7' },
];

const POSITIONS: { code: string; name: string; dept: string; level: number; min: number; max: number }[] = [
  { code: 'GD', name: 'Giám đốc', dept: 'BGD', level: 6, min: 50000000, max: 120000000 },
  { code: 'TPNS', name: 'Trưởng phòng Nhân sự', dept: 'HCNS', level: 4, min: 25000000, max: 45000000 },
  { code: 'CVNS', name: 'Chuyên viên Nhân sự', dept: 'HCNS', level: 2, min: 10000000, max: 20000000 },
  { code: 'KTT', name: 'Kế toán trưởng', dept: 'KT', level: 4, min: 25000000, max: 45000000 },
  { code: 'KTV', name: 'Kế toán viên', dept: 'KT', level: 2, min: 10000000, max: 18000000 },
  { code: 'TPIT', name: 'Trưởng phòng CNTT', dept: 'IT', level: 4, min: 35000000, max: 60000000 },
  { code: 'DEV', name: 'Lập trình viên', dept: 'IT', level: 2, min: 15000000, max: 35000000 },
  { code: 'QA', name: 'Kiểm thử phần mềm', dept: 'IT', level: 2, min: 12000000, max: 25000000 },
  { code: 'TPKD', name: 'Trưởng phòng Kinh doanh', dept: 'KD', level: 4, min: 25000000, max: 50000000 },
  { code: 'NVKD', name: 'Nhân viên Kinh doanh', dept: 'KD', level: 1, min: 8000000, max: 20000000 },
  { code: 'NVMKT', name: 'Nhân viên Marketing', dept: 'MKT', level: 1, min: 9000000, max: 20000000 },
];

const EMPLOYEES: SeedEmployee[] = [
  { code: 'NV0001', name: 'Nguyễn Văn An', gender: 'male', dob: '1978-03-12', dept: 'BGD', pos: 'GD', hire: '2015-01-05', salary: 80000000, status: 'active', email: 'an.nv@hrm.local' },
  { code: 'NV0002', name: 'Trần Thị Bích', gender: 'female', dob: '1986-07-21', dept: 'HCNS', pos: 'TPNS', hire: '2016-04-01', salary: 35000000, status: 'active', email: 'bich.tt@hrm.local' },
  { code: 'NV0003', name: 'Lê Hoàng Cường', gender: 'male', dob: '1984-11-02', dept: 'KT', pos: 'KTT', hire: '2017-02-15', salary: 33000000, status: 'active', email: 'cuong.lh@hrm.local' },
  { code: 'NV0004', name: 'Phạm Minh Đức', gender: 'male', dob: '1988-12-09', dept: 'IT', pos: 'TPIT', hire: '2018-06-01', salary: 45000000, status: 'active', email: 'duc.pm@hrm.local' },
  { code: 'NV0005', name: 'Hoàng Thu Hà', gender: 'female', dob: '1995-05-30', dept: 'HCNS', pos: 'CVNS', hire: '2020-03-02', salary: 15000000, status: 'active', email: 'ha.ht@hrm.local' },
  { code: 'NV0006', name: 'Vũ Thị Lan', gender: 'female', dob: '1993-09-14', dept: 'KT', pos: 'KTV', hire: '2019-08-12', salary: 14000000, status: 'active', email: 'lan.vt@hrm.local' },
  { code: 'NV0007', name: 'Đặng Quốc Huy', gender: 'male', dob: '1996-01-25', dept: 'IT', pos: 'DEV', hire: '2021-05-10', salary: 28000000, status: 'active', email: 'huy.dq@hrm.local' },
  { code: 'NV0008', name: 'Bùi Ngọc Mai', gender: 'female', dob: '1998-12-18', dept: 'IT', pos: 'DEV', hire: '2022-07-01', salary: 22000000, status: 'active', email: 'mai.bn@hrm.local' },
  { code: 'NV0009', name: 'Đỗ Thành Nam', gender: 'male', dob: '1999-04-04', dept: 'IT', pos: 'QA', hire: '2023-02-20', salary: 16000000, status: 'active', email: 'nam.dt@hrm.local' },
  { code: 'NV0010', name: 'Ngô Phương Oanh', gender: 'female', dob: '1990-10-10', dept: 'KD', pos: 'TPKD', hire: '2018-10-01', salary: 32000000, status: 'active', email: 'oanh.np@hrm.local' },
  { code: 'NV0011', name: 'Dương Văn Phúc', gender: 'male', dob: '1997-06-06', dept: 'KD', pos: 'NVKD', hire: '2022-01-10', salary: 12000000, status: 'active', email: 'phuc.dv@hrm.local' },
  { code: 'NV0012', name: 'Lý Thị Quỳnh', gender: 'female', dob: '2000-02-28', dept: 'KD', pos: 'NVKD', hire: '2024-03-04', salary: 11000000, status: 'active', email: 'quynh.lt@hrm.local' },
  { code: 'NV0013', name: 'Trịnh Minh Sơn', gender: 'male', dob: '1994-08-19', dept: 'MKT', pos: 'NVMKT', hire: '2021-09-15', salary: 15000000, status: 'active', email: 'son.tm@hrm.local' },
  { code: 'NV0014', name: 'Mai Anh Thư', gender: 'female', dob: '2001-12-05', dept: 'MKT', pos: 'NVMKT', hire: '2026-10-01', salary: 10000000, status: 'probation', email: 'thu.ma@hrm.local' },
  { code: 'NV0015', name: 'Cao Đình Tuấn', gender: 'male', dob: '2000-07-07', dept: 'IT', pos: 'DEV', hire: '2026-11-03', salary: 18000000, status: 'probation', email: 'tuan.cd@hrm.local' },
  { code: 'NV0016', name: 'Hồ Văn Vinh', gender: 'male', dob: '1992-03-03', dept: 'MKT', pos: 'NVMKT', hire: '2026-09-01', salary: 9000000, status: 'active', email: 'vinh.hv@hrm.local', contractor: true },
  { code: 'NV0017', name: 'Phan Thị Yến', gender: 'female', dob: '1996-11-11', dept: 'KD', pos: 'NVKD', hire: '2023-05-02', salary: 11000000, status: 'resigned', terminated: '2026-06-30', email: 'yen.pt@hrm.local' },
];

/** Tai khoan dang nhap mau */
const USERS: { email: string; password: string; role: string; employee: string }[] = [
  { email: 'admin@hrm.local', password: 'Admin@123', role: 'admin', employee: 'NV0001' },
  { email: 'hr@hrm.local', password: 'Hrm@12345', role: 'hr', employee: 'NV0002' },
  { email: 'ketoan@hrm.local', password: 'Hrm@12345', role: 'accountant', employee: 'NV0003' },
  { email: 'quanly@hrm.local', password: 'Hrm@12345', role: 'manager', employee: 'NV0004' },
  { email: 'nhanvien@hrm.local', password: 'Hrm@12345', role: 'employee', employee: 'NV0007' },
];

async function main(): Promise<void> {
  const conn = await createConnection();
  try {
    const [existing] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS c FROM users');
    if (Number(existing[0].c) > 0) {
      console.log('CSDL đã có dữ liệu người dùng — bỏ qua seed. Chạy "npm run db:fresh" trước nếu muốn làm mới.');
      return;
    }
    await conn.beginTransaction();

    // 1. Cau hinh he thong
    // Upsert: mot so khoa da duoc migration tao san
    for (const s of DEFAULT_SETTINGS) {
      await conn.query(
        `INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, label, description)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), label = VALUES(label), description = VALUES(description)`,
        [s.key, s.value, s.value_type, s.group_name, s.label, s.description ?? null],
      );
    }

    // 2. Phong ban, chuc vu
    const deptIds = new Map<string, number>();
    for (const d of DEPARTMENTS) {
      deptIds.set(
        d.code,
        await insert(conn, 'departments', {
          code: d.code,
          name: d.name,
          parent_id: d.parent ? (deptIds.get(d.parent) ?? null) : null,
          location: d.location,
          is_active: 1,
        }),
      );
    }
    const posIds = new Map<string, number>();
    for (const p of POSITIONS) {
      posIds.set(
        p.code,
        await insert(conn, 'positions', {
          code: p.code,
          name: p.name,
          department_id: deptIds.get(p.dept) ?? null,
          level: p.level,
          min_salary: p.min,
          max_salary: p.max,
          is_active: 1,
        }),
      );
    }

    // 3. Nhan vien + hop dong + qua trinh cong tac
    const empIds = new Map<string, number>();
    for (const [i, e] of EMPLOYEES.entries()) {
      const id = await insert(conn, 'employees', {
        employee_code: e.code,
        full_name: e.name,
        gender: e.gender,
        date_of_birth: e.dob,
        marital_status: i % 3 === 0 ? 'married' : 'single',
        national_id: `0010${String(90000000 + i * 7919).padStart(8, '0')}`,
        tax_code: `80${String(10000000 + i * 3571).padStart(8, '0')}`,
        social_insurance_no: `01${String(20000000 + i * 1237).padStart(8, '0')}`,
        email: e.email,
        phone: `09${String(12345670 + i * 11).slice(0, 8)}`,
        current_address: 'Quận Cầu Giấy, Hà Nội',
        education_level: 'bachelor',
        department_id: deptIds.get(e.dept) ?? null,
        position_id: posIds.get(e.pos) ?? null,
        employment_type: e.contractor ? 'contractor' : 'full_time',
        status: e.status,
        termination_date: e.terminated ?? null,
        termination_reason: e.terminated ? 'Nghỉ việc theo nguyện vọng cá nhân' : null,
        hire_date: e.hire,
        probation_end_date: e.status === 'probation' ? isoDate(new Date(new Date(e.hire).getTime() + 60 * 86400000)) : null,
        base_salary: e.salary,
        insurance_salary: Math.min(e.salary, 46800000),
        pit_method: e.contractor ? 'flat_10' : 'progressive',
        // Doan vien cong doan: nhan vien chinh thuc (tru cong tac vien)
        is_union_member: e.status === 'active' && !e.contractor ? 1 : 0,
        bank_name: 'Vietcombank',
        bank_account_no: `10${String(100000000 + i * 97).padStart(10, '0')}`,
        bank_account_name: e.name.toUpperCase(),
      });
      empIds.set(e.code, id);
      await insert(conn, 'employee_job_histories', {
        employee_id: id,
        change_type: 'hire',
        effective_date: e.hire,
        to_department_id: deptIds.get(e.dept) ?? null,
        to_position_id: posIds.get(e.pos) ?? null,
        new_salary: e.salary,
        note: 'Tiếp nhận nhân sự',
      });
      const probation = e.status === 'probation';
      await insert(conn, 'contracts', {
        contract_no: `HD-${e.hire.slice(0, 4)}${e.hire.slice(5, 7)}-${String(i + 1).padStart(4, '0')}`,
        employee_id: id,
        contract_type: e.contractor ? 'service' : probation ? 'probation' : 'indefinite',
        start_date: e.hire,
        end_date: e.contractor ? `${e.hire.slice(0, 4)}-12-31` : probation ? isoDate(new Date(new Date(e.hire).getTime() + 60 * 86400000)) : null,
        signed_date: e.hire,
        base_salary: e.salary,
        insurance_salary: Math.min(e.salary, 46800000),
        salary_rate: probation ? 85 : 100,
        status: e.terminated ? 'terminated' : 'active',
        terminated_date: e.terminated ?? null,
      });
    }
    // Quan ly truc tiep & truong phong
    const managerOf: Record<string, string> = { HCNS: 'NV0002', KT: 'NV0003', IT: 'NV0004', KD: 'NV0010', MKT: 'NV0010', BGD: 'NV0001' };
    for (const [dept, mgr] of Object.entries(managerOf)) {
      await conn.query('UPDATE departments SET manager_id = ? WHERE id = ?', [empIds.get(mgr) ?? null, deptIds.get(dept) ?? null]);
    }
    for (const e of EMPLOYEES) {
      const mgr = e.code === managerOf[e.dept] ? (e.code === 'NV0001' ? null : 'NV0001') : managerOf[e.dept];
      if (mgr) await conn.query('UPDATE employees SET manager_id = ? WHERE id = ?', [empIds.get(mgr) ?? null, empIds.get(e.code) ?? null]);
    }
    // Nguoi phu thuoc mau
    await insert(conn, 'employee_dependents', {
      employee_id: empIds.get('NV0004') ?? 0,
      full_name: 'Phạm Minh Khang',
      relationship: 'child',
      date_of_birth: '2018-05-20',
      is_tax_dependent: 1,
      deduction_from: '2018-05-01',
    });

    // 4. Tai khoan dang nhap
    for (const u of USERS) {
      const emp = EMPLOYEES.find((e) => e.code === u.employee);
      await insert(conn, 'users', {
        email: u.email,
        password_hash: await bcrypt.hash(u.password, 10),
        full_name: emp?.name ?? u.email,
        role: u.role,
        employee_id: empIds.get(u.employee) ?? null,
        is_active: 1,
      });
    }

    // 5. Ca lam viec, ngay le
    const shiftId = await insert(conn, 'work_shifts', {
      code: 'HC',
      name: 'Hành chính',
      start_time: '08:00:00',
      end_time: '17:00:00',
      break_start: '12:00:00',
      break_end: '13:00:00',
      work_hours: 8,
      late_grace_minutes: 5,
      early_grace_minutes: 5,
      is_default: 1,
      is_active: 1,
    });
    await insert(conn, 'work_shifts', {
      code: 'CA-S',
      name: 'Ca sáng',
      start_time: '06:00:00',
      end_time: '14:00:00',
      work_hours: 8,
      late_grace_minutes: 5,
      early_grace_minutes: 5,
      is_default: 0,
      is_active: 1,
    });
    const year = new Date().getFullYear();
    const holidays: [string, string, boolean][] = [
      [`${year}-01-01`, 'Tết Dương lịch', true],
      [`${year}-04-30`, 'Ngày Giải phóng miền Nam', true],
      [`${year}-05-01`, 'Quốc tế Lao động', true],
      [`${year}-09-01`, 'Quốc khánh (nghỉ liền kề)', true],
      [`${year}-09-02`, 'Quốc khánh', true],
    ];
    if (year === 2026) {
      holidays.push(
        ['2026-02-16', 'Tết Nguyên đán', false],
        ['2026-02-17', 'Tết Nguyên đán', false],
        ['2026-02-18', 'Tết Nguyên đán', false],
        ['2026-02-19', 'Tết Nguyên đán', false],
        ['2026-02-20', 'Tết Nguyên đán', false],
        ['2026-04-26', 'Giỗ Tổ Hùng Vương', false],
      );
    }
    for (const [date, name, recurring] of holidays) {
      await insert(conn, 'holidays', { holiday_date: date, name, is_paid: 1, is_recurring: recurring ? 1 : 0 });
    }

    // 6. Nghi phep
    const leaveTypes: Row[] = [
      { code: 'AL', name: 'Nghỉ phép năm', days_per_year: 12, is_paid: 1, allow_carry_over: 1, max_carry_over_days: 5, color: '#2f6fed' },
      { code: 'SICK', name: 'Nghỉ ốm (hưởng BHXH)', days_per_year: 0, is_paid: 0, requires_attachment: 1, color: '#f59e0b' },
      { code: 'WED', name: 'Nghỉ kết hôn', days_per_year: 3, is_paid: 1, color: '#ec4899' },
      { code: 'FUN', name: 'Nghỉ tang', days_per_year: 3, is_paid: 1, color: '#64748b' },
      { code: 'MAT', name: 'Nghỉ thai sản (BHXH)', days_per_year: 0, is_paid: 0, requires_attachment: 1, color: '#8b5cf6' },
      { code: 'UNPAID', name: 'Nghỉ không lương', days_per_year: 0, is_paid: 0, color: '#94a3b8' },
    ];
    let annualLeaveId = 0;
    for (const lt of leaveTypes) {
      const id = await insert(conn, 'leave_types', { ...lt, is_active: 1 });
      if (lt.code === 'AL') annualLeaveId = id;
    }
    for (const id of empIds.values()) {
      await insert(conn, 'leave_balances', { employee_id: id, leave_type_id: annualLeaveId, year, entitled_days: 12, used_days: 0 });
    }

    // 7. Phu cap
    const allowanceTypes: Row[] = [
      { code: 'LUNCH', name: 'Phụ cấp ăn trưa', is_taxable: 0, tax_exempt_limit: 730000, is_insurable: 0, calculation_type: 'per_workday', default_amount: 730000 },
      { code: 'PHONE', name: 'Phụ cấp điện thoại', is_taxable: 1, tax_exempt_limit: 0, is_insurable: 0, calculation_type: 'fixed', default_amount: 300000 },
      { code: 'TRANS', name: 'Phụ cấp xăng xe', is_taxable: 1, tax_exempt_limit: 0, is_insurable: 0, calculation_type: 'fixed', default_amount: 500000 },
      { code: 'RESP', name: 'Phụ cấp trách nhiệm', is_taxable: 1, tax_exempt_limit: 0, is_insurable: 1, calculation_type: 'fixed', default_amount: 2000000 },
    ];
    const allowanceIds = new Map<string, number>();
    for (const a of allowanceTypes) allowanceIds.set(String(a.code), await insert(conn, 'allowance_types', { ...a, is_active: 1 }));
    for (const e of EMPLOYEES) {
      const id = empIds.get(e.code) ?? 0;
      await insert(conn, 'employee_allowances', { employee_id: id, allowance_type_id: allowanceIds.get('LUNCH') ?? 0, amount: 730000, effective_from: e.hire });
      if (['GD', 'TPNS', 'KTT', 'TPIT', 'TPKD'].includes(e.pos)) {
        await insert(conn, 'employee_allowances', { employee_id: id, allowance_type_id: allowanceIds.get('RESP') ?? 0, amount: 3000000, effective_from: e.hire });
        await insert(conn, 'employee_allowances', { employee_id: id, allowance_type_id: allowanceIds.get('PHONE') ?? 0, amount: 500000, effective_from: e.hire });
      }
    }

    // 8. Danh muc tai chinh & tai san
    const categories: Row[] = [
      { code: 'LUONG', name: 'Chi lương', category_type: 'expense' },
      { code: 'CONGTAC', name: 'Công tác phí', category_type: 'expense' },
      { code: 'VPP', name: 'Văn phòng phẩm', category_type: 'expense' },
      { code: 'TIEPKHACH', name: 'Tiếp khách', category_type: 'expense' },
      { code: 'DAOTAO', name: 'Đào tạo', category_type: 'expense' },
      { code: 'THIETBI', name: 'Mua sắm thiết bị', category_type: 'expense' },
      { code: 'DOANHTHU', name: 'Doanh thu', category_type: 'income' },
      { code: 'THUKHAC', name: 'Thu khác', category_type: 'income' },
    ];
    for (const c of categories) await insert(conn, 'expense_categories', { ...c, is_active: 1 });
    const assetCats: Row[] = [
      { code: 'LAPTOP', name: 'Máy tính xách tay', depreciation_months: 36 },
      { code: 'MONITOR', name: 'Màn hình', depreciation_months: 36 },
      { code: 'PHONE', name: 'Điện thoại', depreciation_months: 24 },
      { code: 'FURN', name: 'Nội thất văn phòng', depreciation_months: 60 },
    ];
    const assetCatIds = new Map<string, number>();
    for (const c of assetCats) assetCatIds.set(String(c.code), await insert(conn, 'asset_categories', c));
    for (let i = 1; i <= 6; i++) {
      const holder = i <= 4 ? empIds.get(['NV0004', 'NV0007', 'NV0008', 'NV0009'][i - 1]) : undefined;
      const assetId = await insert(conn, 'assets', {
        asset_code: `TS${String(i).padStart(4, '0')}`,
        name: i <= 4 ? `Laptop Dell Latitude 54${i}0` : `Màn hình LG 27" #${i}`,
        category_id: assetCatIds.get(i <= 4 ? 'LAPTOP' : 'MONITOR') ?? null,
        serial_no: `SN-${100200 + i}`,
        brand: i <= 4 ? 'Dell' : 'LG',
        purchase_date: '2025-01-15',
        purchase_price: i <= 4 ? 25000000 : 6000000,
        department_id: deptIds.get('IT') ?? null,
        status: holder ? 'assigned' : 'available',
        asset_condition: 'good',
        current_holder_id: holder ?? null,
      });
      if (holder) {
        await insert(conn, 'asset_assignments', { asset_id: assetId, employee_id: holder, assigned_date: '2025-01-20', condition_on_assign: 'new' });
      }
    }

    // 9. Cham cong mau: tu dau thang truoc den hom qua (ngay thu 2 - thu 6)
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let dayIndex = 0;
    for (let d = new Date(firstDay); d < todayStart; d.setDate(d.getDate() + 1)) {
      const wd = d.getDay();
      if (wd === 0 || wd === 6) continue;
      dayIndex++;
      const day = d.getDate();
      const date = isoDate(d);
      for (const [idx, e] of EMPLOYEES.entries()) {
        if (e.hire > date || (e.terminated && e.terminated < date)) continue;
        if ((dayIndex * 3 + idx * 7) % 41 === 0) continue; // thinh thoang vang mat
        const late = (day + idx) % 9 === 0 ? 12 + idx : 0;
        const inMin = late ? late : (day * 7 + idx * 3) % 10;
        const checkIn = `${date} 0${late ? 8 : 7}:${pad(late ? inMin : 50 + inMin)}:00`;
        const checkOut = `${date} 17:${pad((day + idx) % 30)}:00`;
        await insert(conn, 'attendance_records', {
          employee_id: empIds.get(e.code) ?? 0,
          work_date: date,
          shift_id: shiftId,
          check_in_at: checkIn,
          check_out_at: checkOut,
          check_in_method: 'machine',
          late_minutes: late ? inMin : 0,
          worked_minutes: 480,
          work_day_value: 1,
          status: late ? 'late' : 'present',
        });
      }
    }

    // 9b. Don tu mau rai rac 6 thang gan nhat (de bieu do co lich su)
    const [hrUserRows] = await conn.query<RowDataPacket[]>("SELECT id FROM users WHERE email = 'hr@hrm.local'");
    const approverId = Number(hrUserRows[0]?.id ?? 0) || null;
    const [catRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM expense_categories');
    const catId = (code: string): number | null => Number(catRows.find((c) => c.code === code)?.id ?? 0) || null;
    const requesters = ['NV0005', 'NV0006', 'NV0007', 'NV0008', 'NV0009', 'NV0011', 'NV0012', 'NV0013'];
    let claimSeq = 0;
    for (let m = 5; m >= 0; m--) {
      const base = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const ym = `${base.getFullYear()}-${pad(base.getMonth() + 1)}`;
      const isCurrent = m === 0;
      for (let k = 0; k < 2 + (m % 3); k++) {
        const code = requesters[(m * 3 + k) % requesters.length];
        const empId = empIds.get(code) ?? 0;
        const dayOfMonth = Math.min(25, 6 + k * 7 + m);
        const date = `${ym}-${pad(dayOfMonth)}`;
        const created = `${ym}-${pad(Math.max(1, dayOfMonth - 3))} 09:00:00`;
        const approved = !(isCurrent && k === 0);
        // Nghi phep nam 1 ngay
        await insert(conn, 'leave_requests', {
          employee_id: empId,
          leave_type_id: annualLeaveId,
          start_date: date,
          end_date: date,
          total_days: 1,
          reason: 'Giải quyết việc gia đình',
          status: approved ? 'approved' : 'pending',
          approver_id: approved ? approverId : null,
          approved_at: approved ? created : null,
          created_at: created,
        });
        if (approved && base.getFullYear() === year) {
          await conn.query('UPDATE leave_balances SET used_days = used_days + 1 WHERE employee_id = ? AND leave_type_id = ? AND year = ?', [
            empId,
            annualLeaveId,
            year,
          ]);
        }
        // Tang ca 3 gio
        await insert(conn, 'overtime_requests', {
          employee_id: empId,
          work_date: date,
          start_time: '18:00:00',
          end_time: '21:00:00',
          hours: 3,
          overtime_type: 'weekday',
          rate_multiplier: 1.5,
          reason: 'Hoàn thành dự án đúng hạn',
          status: approved ? 'approved' : 'pending',
          approver_id: approved ? approverId : null,
          approved_at: approved ? created : null,
          created_at: created,
        });
        // De nghi thanh toan
        claimSeq++;
        await insert(conn, 'expense_claims', {
          claim_no: `EXP-${ym.replace('-', '')}-${String(claimSeq).padStart(4, '0')}`,
          employee_id: empId,
          category_id: catId(k % 2 ? 'TIEPKHACH' : 'CONGTAC') ?? 0,
          title: k % 2 ? 'Tiếp khách đối tác' : 'Công tác phí gặp khách hàng',
          amount: 350000 + k * 150000 + m * 50000,
          expense_date: date,
          status: isCurrent ? 'pending' : 'paid',
          approver_id: isCurrent ? null : approverId,
          approved_at: isCurrent ? null : created,
          paid_at: isCurrent ? null : created,
          payment_method: isCurrent ? null : 'bank_transfer',
          created_at: created,
        });
      }
    }

    // 9c. So thu chi tu dau nam den thang hien tai + ngan sach phong ban
    let txnSeq = 0;
    for (let month = 1; month <= now.getMonth() + 1; month++) {
      const ym = `${year}-${pad(month)}`;
      const entries: [string, 'income' | 'expense', string, number, string, string | null][] = [
        ['DOANHTHU', 'income', `${ym}-10`, 850000000 + month * 35000000, 'Doanh thu hợp đồng dịch vụ', null],
        ['THUKHAC', 'income', `${ym}-20`, 40000000 + (month % 3) * 15000000, 'Thu khác', null],
        ['VPP', 'expense', `${ym}-05`, 12000000 + (month % 4) * 3000000, 'Văn phòng phẩm', 'HCNS'],
        ['CONGTAC', 'expense', `${ym}-15`, 45000000 + (month % 5) * 8000000, 'Công tác phí kinh doanh', 'KD'],
        ['THIETBI', 'expense', `${ym}-18`, month % 3 === 0 ? 120000000 : 25000000, 'Mua sắm thiết bị', 'IT'],
        ['TIEPKHACH', 'expense', `${ym}-25`, 18000000 + (month % 2) * 9000000, 'Tiếp khách', 'KD'],
      ];
      for (const [code, type, date, amount, desc, dept] of entries) {
        txnSeq++;
        await insert(conn, 'finance_transactions', {
          transaction_no: `TXN-${ym.replace('-', '')}-${String(txnSeq).padStart(4, '0')}`,
          transaction_type: type,
          category_id: catId(code),
          department_id: dept ? (deptIds.get(dept) ?? null) : null,
          amount,
          transaction_date: date,
          payment_method: 'bank_transfer',
          description: desc,
          reference_type: 'manual',
        });
      }
    }
    const budgets: [string, number][] = [
      ['KD', 900000000],
      ['IT', 600000000],
      ['HCNS', 180000000],
    ];
    for (const [dept, amount] of budgets) {
      await insert(conn, 'department_budgets', { department_id: deptIds.get(dept) ?? 0, year, amount, note: 'Ngân sách năm' });
    }

    // 10. Thong bao noi bo
    const adminUser = await conn.query<RowDataPacket[]>("SELECT id FROM users WHERE email = 'admin@hrm.local'");
    await insert(conn, 'announcements', {
      title: 'Chào mừng đến với hệ thống HRM',
      content:
        'Hệ thống quản lý nhân sự đã chính thức đi vào hoạt động. Mọi nhân viên vui lòng chấm công, đăng ký nghỉ phép và xem phiếu lương trực tuyến trên hệ thống.',
      category: 'general',
      priority: 'high',
      is_pinned: 1,
      published_at: `${isoDate(now)} 08:00:00`,
      created_by: Number(adminUser[0][0]?.id ?? null),
    });

    // Du lieu mau bo sung: moi file database/seeds/*.ts export default async (conn) => void, chay theo ten file
    const seedDir = path.join(process.cwd(), 'database', 'seeds');
    const extraSeeds = (await readdir(seedDir).catch(() => [] as string[])).filter((f) => /^\d+_.+\.ts$/.test(f)).sort();
    for (const file of extraSeeds) {
      const mod = (await import(pathToFileURL(path.join(seedDir, file)).href)) as { default: (c: Connection) => Promise<void> };
      process.stdout.write(`   + seed ${file} ... `);
      await mod.default(conn);
      console.log('OK');
    }

    await conn.commit();
    console.log('Đã tạo dữ liệu mẫu thành công.');
    console.log('Tài khoản đăng nhập:');
    console.table(USERS.map((u) => ({ email: u.email, password: u.password, role: u.role })));
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    await conn.end();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
