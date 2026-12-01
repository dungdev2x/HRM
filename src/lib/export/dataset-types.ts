import 'server-only';
import { WhereBuilder } from '@/lib/db';
import type { Action, Module } from '@/lib/permissions';
import { getAccessScope, scopeCondition } from '@/lib/scope';
import type { SelectOption, SessionUser } from '@/types';
import type { DatasetColumnMeta, DatasetFilterMeta, DatasetFilterValues } from '@/types/report';

/** Nguon lua chon dong cho bo loc dang select (nap tu DB khi can) */
export type FilterOptionSource =
  | 'departments'
  | 'positions'
  | 'leave_types'
  | 'expense_categories'
  | 'payroll_periods'
  | 'review_cycles'
  | 'training_courses'
  | 'job_postings'
  | 'asset_categories'
  | 'roles';

export interface DatasetFilterDef extends Omit<DatasetFilterMeta, 'options'> {
  options?: SelectOption[];
  /** Lay lua chon tu DB thay vi options co dinh */
  source?: FilterOptionSource;
}

/** Ban ghi du lieu xuat: khoa = key cua cot */
export type DatasetRow = Record<string, unknown>;

/**
 * Bo du lieu xuat / bao cao.
 * fetch() PHAI tu ap dung pham vi du lieu theo quyen cua nguoi dung (getAccessScope).
 */
export interface ExportDataset {
  key: string;
  title: string;
  /** Nhom hien thi trong trinh tao bao cao */
  group: string;
  description: string;
  module: Module;
  /** Quyen toi thieu tren module (mac dinh view) */
  action?: Action;
  columns: DatasetColumnMeta[];
  filters: DatasetFilterDef[];
  fetch: (filter: DatasetFilterValues, user: SessionUser) => Promise<DatasetRow[]>;
}

/** So dong toi da moi lan xuat / chay bao cao */
export const MAX_EXPORT_ROWS = 10000;

/** Khai bao cot ngan gon: col('full_name', 'Họ tên') */
export function col(key: string, header: string, format: DatasetColumnMeta['format'] = 'text', defaultVisible = true): DatasetColumnMeta {
  return { key, header, format, defaultVisible };
}

/** Ap dung pham vi du lieu (ca nhan / nhom / toan bo) vao WhereBuilder */
export async function applyScope(w: WhereBuilder, user: SessionUser, module: Module, column: string): Promise<void> {
  const sc = scopeCondition(await getAccessScope(user, module), column);
  if (sc.clause) w.raw(sc.clause, ...sc.params);
}

/** Doi gia tri enum sang nhan tieng Viet cho cac cot chi dinh */
export function mapLabels<T extends DatasetRow>(rows: T[], maps: Record<string, Record<string, string>>): T[] {
  return rows.map((r) => {
    const out: DatasetRow = { ...r };
    for (const [key, labels] of Object.entries(maps)) {
      const v = out[key];
      if (typeof v === 'string' && labels[v]) out[key] = labels[v];
    }
    return out as T;
  });
}

/** Bien dict nhan thanh options cho bo loc select */
export function labelOptions(labels: Record<string, string>): SelectOption[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

/* ------------------------- Bo loc dung chung ------------------------- */

export const F_SEARCH = (label = 'Tìm kiếm'): DatasetFilterDef => ({ name: 'search', label, type: 'search' });
export const F_DEPARTMENT: DatasetFilterDef = { name: 'department_id', label: 'Phòng ban', type: 'select', source: 'departments' };
export const F_FROM: DatasetFilterDef = { name: 'from', label: 'Từ ngày', type: 'date' };
export const F_TO: DatasetFilterDef = { name: 'to', label: 'Đến ngày', type: 'date' };
export const F_YEAR: DatasetFilterDef = { name: 'year', label: 'Năm', type: 'year' };
export const F_MONTH: DatasetFilterDef = { name: 'month', label: 'Tháng', type: 'month' };
export const F_STATUS = (labels: Record<string, string>, label = 'Trạng thái'): DatasetFilterDef => ({
  name: 'status',
  label,
  type: 'select',
  options: labelOptions(labels),
});

/** Doc so nguyen duong tu bo loc */
export function num(v: string | undefined): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}
