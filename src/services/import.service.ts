import 'server-only';
import { execute, insertRow, paginate, query, transaction } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { can, type Module } from '@/lib/permissions';
import { buildWorkbook, readWorkbookRows, type ExcelColumn } from '@/lib/export/excel';
import { EMPLOYEE_STATUS_LABELS, EMPLOYMENT_TYPE_LABELS, GENDER_LABELS, type Paginated, type SessionUser } from '@/types';
import type {
  ImportCommitResult,
  ImportJobWithUser,
  ImportPreview,
  ImportPreviewRow,
  ImportRowError,
  ImportType,
} from '@/types/report';
import { employeeSchema, type EmployeeInput } from '@/validations/employee';
import { employeeAllowanceSchema } from '@/validations/payroll';
import { isDateLocked } from './attendance-lock.service';
import { upsertAttendanceTimes } from './attendance.service';
import { createEmployee, getEmployee, updateEmployee } from './employee.service';
import { getNumberSetting } from './settings.service';

/**
 * NHAP DU LIEU TU EXCEL.
 * Quy trinh: tai file mau -> dien du lieu -> xem truoc (kiem tra tung dong, chua ghi gi) -> xac nhan nhap.
 * File duoc gui lai o buoc xac nhan (khong luu tam tren server).
 */

interface ImportColumn {
  key: string;
  header: string;
  required: boolean;
  example: string;
  note: string;
}

/** 1 dong da kiem tra: payload de ghi neu hop le */
interface CheckedRow<T> {
  row: number;
  values: Record<string, string>;
  action: 'create' | 'update';
  errors: string[];
  payload: T | null;
}

/** Module can quyen quan ly de nhap tung loai du lieu (ngoai quyen imports:manage) */
export const IMPORT_MODULE: Record<ImportType, Module> = {
  employees: 'employees',
  attendance: 'attendance',
  employee_allowances: 'allowances',
};

export function canImportType(user: SessionUser, type: ImportType): boolean {
  return can(user.role, 'imports', 'manage') && can(user.role, IMPORT_MODULE[type], 'manage');
}

/* ------------------------------ Tien ich doc o ------------------------------ */

function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** Chap nhan 'YYYY-MM-DD', 'DD/MM/YYYY', 'D/M/YYYY', ngay Excel -> 'YYYY-MM-DD' | null */
function parseDate(v: unknown): string | null {
  const s = cellText(v);
  if (!s) return null;
  let y: number;
  let mo: number;
  let d: number;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else {
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (!m) return 'invalid';
    [y, mo, d] = [Number(m[3]), Number(m[2]), Number(m[1])];
  }
  // Kiem tra ngay co that (vd 31/02 khong hop le)
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return 'invalid';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Chap nhan 'HH:mm', 'HH:mm:ss', gio Excel ('1899-12-30 08:05') -> 'HH:mm:00' | null */
function parseTime(v: unknown): string | null {
  const s = cellText(v);
  if (!s) return null;
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return 'invalid';
  return `${m[1].padStart(2, '0')}:${m[2]}:${m[3] ?? '00'}`;
}

function parseNumber(v: unknown): number | null {
  const s = cellText(v).replace(/[.\s₫đ]/g, '').replace(',', '.');
  if (!s) return null;
  const n = typeof v === 'number' ? v : Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const norm = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

/** Doi nhan tieng Viet hoac ma (vd "Nữ" / "female") sang ma enum */
function enumValue<K extends string>(v: unknown, labels: Record<K, string>): K | null | 'invalid' {
  const s = cellText(v);
  if (!s) return null;
  const n = norm(s);
  for (const key of Object.keys(labels) as K[]) {
    if (norm(key) === n || norm(labels[key]) === n) return key;
  }
  return 'invalid';
}

function zodMessages(issues: { path: PropertyKey[]; message: string }[], headerOf: (key: string) => string): string[] {
  return issues.map((i) => `${headerOf(String(i.path[0] ?? ''))}: ${i.message}`);
}

/* ------------------------------ Dinh nghia cot ------------------------------ */

const EMPLOYEE_COLUMNS: ImportColumn[] = [
  { key: 'employee_code', header: 'Mã NV', required: false, example: 'NV0100', note: 'Trùng mã có sẵn = cập nhật; để trống = tạo mới, tự sinh mã' },
  { key: 'full_name', header: 'Họ tên', required: true, example: 'Nguyễn Văn Bình', note: '' },
  { key: 'gender', header: 'Giới tính', required: true, example: 'Nam', note: 'Nam / Nữ / Khác' },
  { key: 'date_of_birth', header: 'Ngày sinh', required: false, example: '15/08/1995', note: 'dd/mm/yyyy' },
  { key: 'email', header: 'Email', required: false, example: 'binh.nv@congty.vn', note: '' },
  { key: 'phone', header: 'Điện thoại', required: false, example: '0912345678', note: '' },
  { key: 'department_code', header: 'Mã phòng ban', required: false, example: 'IT', note: 'Theo mã trong danh mục phòng ban' },
  { key: 'position_code', header: 'Mã chức vụ', required: false, example: 'DEV', note: 'Theo mã trong danh mục chức vụ' },
  { key: 'employment_type', header: 'Loại hình', required: false, example: 'Toàn thời gian', note: Object.values(EMPLOYMENT_TYPE_LABELS).join(' / ') },
  { key: 'status', header: 'Trạng thái', required: false, example: 'Thử việc', note: Object.values(EMPLOYEE_STATUS_LABELS).join(' / ') },
  { key: 'hire_date', header: 'Ngày vào làm', required: true, example: '01/12/2026', note: 'dd/mm/yyyy' },
  { key: 'base_salary', header: 'Lương cơ bản', required: false, example: '15000000', note: 'Số, không có dấu phân cách' },
  { key: 'national_id', header: 'Số CCCD', required: false, example: '001095012345', note: '' },
  { key: 'tax_code', header: 'Mã số thuế', required: false, example: '8012345678', note: '' },
  { key: 'social_insurance_no', header: 'Số sổ BHXH', required: false, example: '0112345678', note: '' },
  { key: 'bank_name', header: 'Ngân hàng', required: false, example: 'Vietcombank', note: '' },
  { key: 'bank_account_no', header: 'Số tài khoản', required: false, example: '0011001234567', note: '' },
  { key: 'current_address', header: 'Địa chỉ hiện tại', required: false, example: 'Cầu Giấy, Hà Nội', note: '' },
];

const ATTENDANCE_COLUMNS: ImportColumn[] = [
  { key: 'employee_code', header: 'Mã NV', required: true, example: 'NV0007', note: '' },
  { key: 'work_date', header: 'Ngày', required: true, example: '25/11/2026', note: 'dd/mm/yyyy; tháng đã khóa công sẽ bị từ chối' },
  { key: 'check_in', header: 'Giờ vào', required: false, example: '07:55', note: 'HH:mm' },
  { key: 'check_out', header: 'Giờ ra', required: false, example: '17:05', note: 'HH:mm; để trống nếu chưa chấm ra' },
  { key: 'note', header: 'Ghi chú', required: false, example: 'Máy chấm công tầng 8', note: '' },
];

const ALLOWANCE_COLUMNS: ImportColumn[] = [
  { key: 'employee_code', header: 'Mã NV', required: true, example: 'NV0007', note: '' },
  { key: 'allowance_code', header: 'Mã phụ cấp', required: true, example: 'PHONE', note: 'Theo mã trong danh mục loại phụ cấp' },
  { key: 'amount', header: 'Số tiền', required: true, example: '500000', note: 'Số tiền / tháng' },
  { key: 'effective_from', header: 'Hiệu lực từ', required: true, example: '01/12/2026', note: 'dd/mm/yyyy' },
  { key: 'effective_to', header: 'Hiệu lực đến', required: false, example: '', note: 'Để trống = không thời hạn' },
  { key: 'note', header: 'Ghi chú', required: false, example: '', note: '' },
];

const COLUMNS: Record<ImportType, ImportColumn[]> = {
  employees: EMPLOYEE_COLUMNS,
  attendance: ATTENDANCE_COLUMNS,
  employee_allowances: ALLOWANCE_COLUMNS,
};

const TEMPLATE_NAMES: Record<ImportType, string> = {
  employees: 'mau-nhap-nhan-vien.xlsx',
  attendance: 'mau-nhap-cham-cong.xlsx',
  employee_allowances: 'mau-nhap-phu-cap.xlsx',
};

export function templateFileName(type: ImportType): string {
  return TEMPLATE_NAMES[type];
}

/** File mau: sheet du lieu (dong tieu de + 1 dong vi du) + sheet huong dan */
export async function buildTemplate(type: ImportType): Promise<Buffer> {
  const cols = COLUMNS[type];
  const excelCols: ExcelColumn[] = cols.map((c) => ({ header: c.header, key: c.key, width: Math.max(14, c.header.length + 6), format: 'text' }));
  const example: Record<string, unknown> = Object.fromEntries(cols.map((c) => [c.key, c.example]));
  return buildWorkbook([
    { name: 'Dữ liệu', columns: excelCols, rows: [example] },
    {
      name: 'Hướng dẫn',
      title: 'Hướng dẫn điền file',
      subtitle: 'Giữ nguyên dòng tiêu đề ở sheet "Dữ liệu"; xóa dòng ví dụ trước khi nhập. Ngày theo dạng dd/mm/yyyy.',
      columns: [
        { header: 'Cột', key: 'header', width: 22 },
        { header: 'Bắt buộc', key: 'required', width: 10 },
        { header: 'Ghi chú', key: 'note', width: 70 },
      ],
      rows: cols.map((c) => ({ header: c.header, required: c.required ? 'Có' : '', note: c.note })),
    },
  ]);
}

/** Doc file, anh xa tieu de tieng Viet -> khoa cot */
async function readRows(type: ImportType, buffer: ArrayBuffer): Promise<{ row: number; data: Record<string, unknown> }[]> {
  const cols = COLUMNS[type];
  const { headers, rows } = await readWorkbookRows(buffer);
  const byHeader = new Map(cols.map((c) => [norm(c.header), c.key]));
  const missing = cols.filter((c) => c.required && !headers.some((h) => norm(h) === norm(c.header)));
  if (missing.length) throw new AppError(`File thiếu cột bắt buộc: ${missing.map((c) => c.header).join(', ')}. Vui lòng dùng file mẫu.`, 422);
  const max = await getNumberSetting('imports.max_rows', 2000);
  if (rows.length > max) throw new AppError(`File có ${rows.length} dòng, vượt giới hạn ${max} dòng mỗi lần nhập`, 422);
  if (rows.length === 0) throw new AppError('File không có dòng dữ liệu nào', 422);
  return rows.map((r, i) => {
    const data: Record<string, unknown> = {};
    for (const [h, v] of Object.entries(r)) {
      const key = byHeader.get(norm(h));
      if (key) data[key] = v;
    }
    return { row: i + 2, data };
  });
}

const headerOf = (type: ImportType) => (key: string): string => COLUMNS[type].find((c) => c.key === key)?.header ?? key;

function displayValues(type: ImportType, data: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(COLUMNS[type].map((c) => [c.key, cellText(data[c.key])]));
}

/* ------------------------------ Kiem tra tung loai ------------------------------ */

interface EmployeePayload {
  id: number | null;
  input: EmployeeInput;
}

async function codeMap(table: 'departments' | 'positions'): Promise<Map<string, number>> {
  const rows = await query<{ id: number; code: string }>(`SELECT id, code FROM ${table}`);
  return new Map(rows.map((r) => [r.code.toUpperCase(), r.id]));
}

async function checkEmployees(rows: { row: number; data: Record<string, unknown> }[]): Promise<CheckedRow<EmployeePayload>[]> {
  const [depts, positions, existing] = await Promise.all([
    codeMap('departments'),
    codeMap('positions'),
    query<{ id: number; employee_code: string }>('SELECT id, employee_code FROM employees WHERE deleted_at IS NULL'),
  ]);
  const byCode = new Map(existing.map((e) => [e.employee_code.toUpperCase(), e.id]));
  const seen = new Set<string>();
  const out: CheckedRow<EmployeePayload>[] = [];
  for (const { row, data } of rows) {
    const errors: string[] = [];
    const code = cellText(data.employee_code).toUpperCase();
    if (code) {
      if (seen.has(code)) errors.push(`Mã NV ${code} bị trùng trong file`);
      seen.add(code);
    }
    const id = code ? (byCode.get(code) ?? null) : null;
    const raw: Record<string, unknown> = {};
    // Chi lay o co gia tri: khi cap nhat, o trong = giu nguyen
    const set = (key: string, value: unknown): void => {
      if (value !== null && value !== undefined && value !== '') raw[key] = value;
    };
    for (const k of ['full_name', 'email', 'phone', 'national_id', 'tax_code', 'social_insurance_no', 'bank_name', 'bank_account_no', 'current_address']) {
      set(k, cellText(data[k]) || null);
    }
    if (code) raw.employee_code = code;
    for (const k of ['date_of_birth', 'hire_date']) {
      const d = parseDate(data[k]);
      if (d === 'invalid') errors.push(`${headerOf('employees')(k)}: ngày không hợp lệ`);
      else set(k, d);
    }
    const gender = enumValue(data.gender, GENDER_LABELS);
    const empType = enumValue(data.employment_type, EMPLOYMENT_TYPE_LABELS);
    const status = enumValue(data.status, EMPLOYEE_STATUS_LABELS);
    if (gender === 'invalid') errors.push('Giới tính: giá trị không hợp lệ');
    else set('gender', gender);
    if (empType === 'invalid') errors.push('Loại hình: giá trị không hợp lệ');
    else set('employment_type', empType);
    if (status === 'invalid') errors.push('Trạng thái: giá trị không hợp lệ');
    else set('status', status);
    const salary = parseNumber(data.base_salary);
    if (Number.isNaN(salary)) errors.push('Lương cơ bản: phải là số');
    else set('base_salary', salary);
    const dCode = cellText(data.department_code).toUpperCase();
    if (dCode) {
      if (depts.has(dCode)) raw.department_id = depts.get(dCode);
      else errors.push(`Mã phòng ban "${dCode}" không tồn tại`);
    }
    const pCode = cellText(data.position_code).toUpperCase();
    if (pCode) {
      if (positions.has(pCode)) raw.position_id = positions.get(pCode);
      else errors.push(`Mã chức vụ "${pCode}" không tồn tại`);
    }

    let payload: EmployeePayload | null = null;
    if (errors.length === 0) {
      let base: Record<string, unknown> = {};
      if (id) {
        const current = await getEmployee(id);
        base = { ...current };
      }
      const parsed = employeeSchema.safeParse({ ...base, ...raw });
      if (parsed.success) payload = { id, input: parsed.data };
      else errors.push(...zodMessages(parsed.error.issues, headerOf('employees')));
    }
    out.push({ row, values: displayValues('employees', data), action: id ? 'update' : 'create', errors, payload });
  }
  return out;
}

interface AttendancePayload {
  employee_id: number;
  work_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  note: string | null;
}

async function checkAttendance(rows: { row: number; data: Record<string, unknown> }[]): Promise<CheckedRow<AttendancePayload>[]> {
  const emps = await query<{ id: number; employee_code: string }>('SELECT id, employee_code FROM employees WHERE deleted_at IS NULL');
  const byCode = new Map(emps.map((e) => [e.employee_code.toUpperCase(), e.id]));
  const existing = new Set(
    (await query<{ k: string }>("SELECT CONCAT(employee_id, '|', work_date) AS k FROM attendance_records")).map((r) => r.k),
  );
  const lockCache = new Map<string, boolean>();
  const seen = new Set<string>();
  const out: CheckedRow<AttendancePayload>[] = [];
  for (const { row, data } of rows) {
    const errors: string[] = [];
    const code = cellText(data.employee_code).toUpperCase();
    const empId = byCode.get(code);
    if (!code) errors.push('Mã NV là bắt buộc');
    else if (!empId) errors.push(`Không tìm thấy nhân viên mã ${code}`);
    const date = parseDate(data.work_date);
    if (!date) errors.push('Ngày là bắt buộc');
    else if (date === 'invalid') errors.push('Ngày không hợp lệ');
    const tin = parseTime(data.check_in);
    const tout = parseTime(data.check_out);
    if (tin === 'invalid') errors.push('Giờ vào không hợp lệ (HH:mm)');
    if (tout === 'invalid') errors.push('Giờ ra không hợp lệ (HH:mm)');
    if (!tin && !tout) errors.push('Cần ít nhất giờ vào hoặc giờ ra');
    if (tin && tout && tin !== 'invalid' && tout !== 'invalid' && tout <= tin) errors.push('Giờ ra phải sau giờ vào');
    if (date && date !== 'invalid') {
      const ym = date.slice(0, 7);
      if (!lockCache.has(ym)) lockCache.set(ym, await isDateLocked(date));
      if (lockCache.get(ym)) errors.push(`Tháng ${Number(date.slice(5, 7))}/${date.slice(0, 4)} đã khóa công`);
      const k = `${empId}|${date}`;
      if (seen.has(k)) errors.push('Trùng nhân viên và ngày trong file');
      seen.add(k);
    }
    const ok = errors.length === 0 && empId && date && date !== 'invalid';
    out.push({
      row,
      values: displayValues('attendance', data),
      action: ok && existing.has(`${empId}|${date}`) ? 'update' : 'create',
      errors,
      payload: ok
        ? {
            employee_id: empId,
            work_date: date,
            check_in_at: tin && tin !== 'invalid' ? `${date} ${tin}` : null,
            check_out_at: tout && tout !== 'invalid' ? `${date} ${tout}` : null,
            note: cellText(data.note) || null,
          }
        : null,
    });
  }
  return out;
}

interface AllowancePayload {
  employee_id: number;
  allowance_type_id: number;
  amount: number;
  effective_from: string;
  effective_to: string | null;
  note: string | null;
}

async function checkAllowances(rows: { row: number; data: Record<string, unknown> }[]): Promise<CheckedRow<AllowancePayload>[]> {
  const [emps, types] = await Promise.all([
    query<{ id: number; employee_code: string }>('SELECT id, employee_code FROM employees WHERE deleted_at IS NULL'),
    query<{ id: number; code: string }>('SELECT id, code FROM allowance_types'),
  ]);
  const empBy = new Map(emps.map((e) => [e.employee_code.toUpperCase(), e.id]));
  const typeBy = new Map(types.map((t) => [t.code.toUpperCase(), t.id]));
  return rows.map(({ row, data }) => {
    const errors: string[] = [];
    const code = cellText(data.employee_code).toUpperCase();
    const aCode = cellText(data.allowance_code).toUpperCase();
    if (code && !empBy.has(code)) errors.push(`Không tìm thấy nhân viên mã ${code}`);
    if (aCode && !typeBy.has(aCode)) errors.push(`Mã phụ cấp "${aCode}" không tồn tại`);
    const from = parseDate(data.effective_from);
    const to = parseDate(data.effective_to);
    if (from === 'invalid') errors.push('Hiệu lực từ: ngày không hợp lệ');
    if (to === 'invalid') errors.push('Hiệu lực đến: ngày không hợp lệ');
    const amount = parseNumber(data.amount);
    if (Number.isNaN(amount)) errors.push('Số tiền: phải là số');
    let payload: AllowancePayload | null = null;
    if (errors.length === 0) {
      const parsed = employeeAllowanceSchema.safeParse({
        employee_id: empBy.get(code),
        allowance_type_id: typeBy.get(aCode),
        amount,
        effective_from: from,
        effective_to: to,
        note: cellText(data.note) || null,
      });
      if (parsed.success) payload = parsed.data;
      else
        errors.push(
          ...zodMessages(parsed.error.issues, (k) =>
            k === 'employee_id' ? 'Mã NV' : k === 'allowance_type_id' ? 'Mã phụ cấp' : headerOf('employee_allowances')(k),
          ),
        );
    }
    return { row, values: displayValues('employee_allowances', data), action: 'create' as const, errors, payload };
  });
}

type AnyChecked = CheckedRow<EmployeePayload> | CheckedRow<AttendancePayload> | CheckedRow<AllowancePayload>;

async function checkFile(type: ImportType, buffer: ArrayBuffer): Promise<AnyChecked[]> {
  const rows = await readRows(type, buffer);
  if (type === 'employees') return checkEmployees(rows);
  if (type === 'attendance') return checkAttendance(rows);
  return checkAllowances(rows);
}

/* ------------------------------ Xem truoc / nhap ------------------------------ */

export async function previewImport(type: ImportType, fileName: string, buffer: ArrayBuffer): Promise<ImportPreview> {
  const checked = await checkFile(type, buffer);
  const rows: ImportPreviewRow[] = checked.map((c) => ({ row: c.row, values: c.values, action: c.action, errors: c.errors }));
  const invalid = rows.filter((r) => r.errors.length > 0).length;
  return {
    import_type: type,
    file_name: fileName,
    columns: COLUMNS[type].map((c) => ({ key: c.key, label: c.header })),
    rows,
    total: rows.length,
    valid: rows.length - invalid,
    invalid,
  };
}

/** Ghi cac dong hop le; dong loi duoc bo qua va ghi vao lich su */
export async function commitImport(type: ImportType, fileName: string, buffer: ArrayBuffer, user: SessionUser): Promise<ImportCommitResult> {
  const checked = await checkFile(type, buffer);
  const errors: ImportRowError[] = checked.filter((c) => c.errors.length).map((c) => ({ row: c.row, messages: c.errors }));
  let success = 0;

  if (type === 'employees') {
    // Moi dong 1 giao dich (dung lai service ho so de ghi qua trinh cong tac)
    for (const c of checked as CheckedRow<EmployeePayload>[]) {
      if (!c.payload) continue;
      try {
        if (c.payload.id) await updateEmployee(c.payload.id, c.payload.input, user);
        else await createEmployee(c.payload.input, user);
        success++;
      } catch (err) {
        errors.push({ row: c.row, messages: [err instanceof Error ? err.message : 'Lỗi không xác định'] });
      }
    }
  } else if (type === 'attendance') {
    const valid = (checked as CheckedRow<AttendancePayload>[]).filter((c) => c.payload);
    await transaction(async (conn) => {
      for (const c of valid) {
        const p = c.payload as AttendancePayload;
        await upsertAttendanceTimes(p.employee_id, p.work_date, p.check_in_at, p.check_out_at, p.note, conn);
        await execute("UPDATE attendance_records SET check_in_method = 'machine' WHERE employee_id = ? AND work_date = ?", [p.employee_id, p.work_date], conn);
      }
    });
    success = valid.length;
  } else {
    const valid = (checked as CheckedRow<AllowancePayload>[]).filter((c) => c.payload);
    await transaction(async (conn) => {
      for (const c of valid) await insertRow('employee_allowances', { ...(c.payload as AllowancePayload) }, conn);
    });
    success = valid.length;
  }

  errors.sort((a, b) => a.row - b.row);
  const status = success === 0 ? 'failed' : errors.length ? 'partial' : 'completed';
  const jobId = await insertRow('import_jobs', {
    import_type: type,
    file_name: fileName.slice(0, 255),
    status,
    total_rows: checked.length,
    success_rows: success,
    error_rows: errors.length,
    errors: errors.length ? JSON.stringify(errors.slice(0, 500)) : null,
    created_by: user.id,
  });
  return { job_id: jobId, total: checked.length, success, errors };
}

export async function listImportJobs(page: number, pageSize = 20): Promise<Paginated<ImportJobWithUser>> {
  const result = await paginate<Omit<ImportJobWithUser, 'errors'> & { errors: string | null }>(
    // CAST JSON -> utf8mb4 de giu nguyen tieng Viet trong thong bao loi
    `SELECT j.id, j.import_type, j.file_name, j.status, j.total_rows, j.success_rows, j.error_rows, j.created_by,
            j.created_at, j.updated_at, CAST(j.errors AS CHAR CHARACTER SET utf8mb4) AS errors, u.full_name AS created_by_name
     FROM import_jobs j LEFT JOIN users u ON u.id = j.created_by ORDER BY j.id DESC`,
    'SELECT COUNT(*) FROM import_jobs',
    [],
    page,
    pageSize,
  );
  return {
    ...result,
    items: result.items.map((j) => ({ ...j, errors: j.errors ? (JSON.parse(j.errors) as ImportRowError[]) : null })),
  };
}
