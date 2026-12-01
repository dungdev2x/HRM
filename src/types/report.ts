import type { DateTimeString, SelectOption, Timestamps } from './common';

/* ------------------------------ Khoa cong ------------------------------ */

/** Ban ghi bang attendance_locks */
export interface AttendanceLock {
  id: number;
  year: number;
  month: number;
  note: string | null;
  locked_by: number | null;
  locked_at: DateTimeString;
}

export interface AttendanceLockWithUser extends AttendanceLock {
  locked_by_name: string | null;
}

/* ------------------------------ Nhap Excel ------------------------------ */

export const IMPORT_TYPES = ['employees', 'attendance', 'employee_allowances'] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];
export const IMPORT_TYPE_LABELS: Record<ImportType, string> = {
  employees: 'Hồ sơ nhân viên',
  attendance: 'Dữ liệu chấm công',
  employee_allowances: 'Phụ cấp nhân viên',
};

export const IMPORT_STATUSES = ['completed', 'partial', 'failed'] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];
export const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = {
  completed: 'Thành công',
  partial: 'Một phần',
  failed: 'Thất bại',
};

/** Loi cua 1 dong khi nhap */
export interface ImportRowError {
  /** So dong trong file Excel (dong tieu de = 1) */
  row: number;
  messages: string[];
}

/** Ban ghi bang import_jobs */
export interface ImportJob extends Timestamps {
  id: number;
  import_type: ImportType;
  file_name: string;
  status: ImportStatus;
  total_rows: number;
  success_rows: number;
  error_rows: number;
  errors: ImportRowError[] | null;
  created_by: number | null;
}

export interface ImportJobWithUser extends ImportJob {
  created_by_name: string | null;
}

/** 1 dong trong ket qua xem truoc */
export interface ImportPreviewRow {
  row: number;
  /** Gia tri tom tat de hien thi */
  values: Record<string, string>;
  /** Hanh dong se thuc hien: tao moi / cap nhat */
  action: 'create' | 'update';
  errors: string[];
}

export interface ImportPreview {
  import_type: ImportType;
  file_name: string;
  columns: { key: string; label: string }[];
  rows: ImportPreviewRow[];
  total: number;
  valid: number;
  invalid: number;
}

export interface ImportCommitResult {
  job_id: number;
  total: number;
  success: number;
  errors: ImportRowError[];
}

/* --------------------- Bo du lieu xuat & bao cao tu tao --------------------- */

export type DatasetColumnFormat = 'text' | 'number' | 'decimal' | 'money' | 'percent' | 'date' | 'datetime';

/** Thong tin cot cua bo du lieu (gui duoc sang client) */
export interface DatasetColumnMeta {
  key: string;
  header: string;
  format: DatasetColumnFormat;
  /** Hien mac dinh khi xuat / tao bao cao moi */
  defaultVisible: boolean;
}

export type DatasetFilterType = 'search' | 'select' | 'date' | 'month' | 'year' | 'number';

export interface DatasetFilterMeta {
  name: string;
  label: string;
  type: DatasetFilterType;
  options?: SelectOption[];
}

/** Mo ta bo du lieu (khong gom ham lay du lieu) - dung cho trinh tao bao cao */
export interface DatasetMeta {
  key: string;
  title: string;
  group: string;
  description: string;
  columns: DatasetColumnMeta[];
  filters: DatasetFilterMeta[];
}

/** Gia tri bo loc: ten -> gia tri chuoi */
export type DatasetFilterValues = Record<string, string>;

/** Ban ghi bang saved_reports */
export interface SavedReport extends Timestamps {
  id: number;
  name: string;
  description: string | null;
  dataset_key: string;
  columns: string[];
  filters: DatasetFilterValues;
  sort_column: string | null;
  sort_direction: 'asc' | 'desc';
  is_shared: boolean;
  owner_user_id: number | null;
}

export interface SavedReportWithOwner extends SavedReport {
  owner_name: string | null;
  dataset_title: string;
}

/** Ket qua chay bao cao (xem truoc / xem) */
export interface ReportRunResult {
  columns: DatasetColumnMeta[];
  rows: Record<string, unknown>[];
  total: number;
  truncated: boolean;
}
