import 'server-only';
import { query } from '@/lib/db';
import { can } from '@/lib/permissions';
import { monthOptions, yearOptions } from '@/services/lookup.service';
import type { SelectOption, SessionUser } from '@/types';
import type { DatasetColumnMeta, DatasetFilterMeta, DatasetFilterValues, DatasetMeta, ReportRunResult } from '@/types/report';
import type { DatasetFilterDef, DatasetRow, ExportDataset, FilterOptionSource } from './dataset-types';
import { ATTENDANCE_DATASETS } from './datasets/attendance';
import { HR_DATASETS } from './datasets/hr';
import { PAYROLL_FINANCE_DATASETS } from './datasets/payroll-finance';
import { TALENT_DATASETS } from './datasets/talent';

/**
 * DANG KY BO DU LIEU XUAT / BAO CAO.
 * - API /api/exports/[dataset]?format=xlsx|pdf&<bo loc>&columns=a,b,c
 * - Trinh tao bao cao (/reports) dung cung danh sach nay.
 * Them bo du lieu moi: tao ExportDataset trong datasets/*.ts va them vao mang ben duoi.
 */
export const DATASETS: ExportDataset[] = [...HR_DATASETS, ...ATTENDANCE_DATASETS, ...PAYROLL_FINANCE_DATASETS, ...TALENT_DATASETS];

const BY_KEY = new Map(DATASETS.map((d) => [d.key, d]));

export function getDataset(key: string): ExportDataset | undefined {
  return BY_KEY.get(key);
}

export function canUseDataset(user: SessionUser, ds: ExportDataset): boolean {
  return can(user.role, ds.module, ds.action ?? 'view');
}

/** Cac bo du lieu nguoi dung duoc phep dung */
export function datasetsFor(user: SessionUser): ExportDataset[] {
  return DATASETS.filter((d) => canUseDataset(user, d));
}

async function sourceOptions(source: FilterOptionSource): Promise<SelectOption[]> {
  const sql: Record<FilterOptionSource, string> = {
    departments: 'SELECT id AS value, name AS label FROM departments ORDER BY name',
    positions: 'SELECT id AS value, name AS label FROM positions ORDER BY name',
    leave_types: 'SELECT id AS value, name AS label FROM leave_types ORDER BY name',
    expense_categories: 'SELECT id AS value, name AS label FROM expense_categories ORDER BY name',
    payroll_periods: 'SELECT id AS value, name AS label FROM payroll_periods ORDER BY year DESC, month DESC',
    review_cycles: 'SELECT id AS value, name AS label FROM review_cycles ORDER BY start_date DESC',
    training_courses: 'SELECT id AS value, title AS label FROM training_courses ORDER BY start_date DESC',
    job_postings: 'SELECT id AS value, title AS label FROM job_postings ORDER BY created_at DESC',
    asset_categories: 'SELECT id AS value, name AS label FROM asset_categories ORDER BY name',
    roles: 'SELECT code AS value, name AS label FROM roles ORDER BY is_system DESC, id',
  };
  return query<SelectOption>(sql[source]);
}

async function resolveFilter(f: DatasetFilterDef): Promise<DatasetFilterMeta> {
  const { source, ...rest } = f;
  if (f.type === 'year') return { ...rest, type: 'select', options: yearOptions() };
  if (f.type === 'month') return { ...rest, type: 'select', options: monthOptions() };
  if (source) return { ...rest, options: await sourceOptions(source) };
  return rest;
}

/** Mo ta day du (kem lua chon bo loc) gui sang client */
export async function getDatasetMeta(ds: ExportDataset): Promise<DatasetMeta> {
  return {
    key: ds.key,
    title: ds.title,
    group: ds.group,
    description: ds.description,
    columns: ds.columns,
    filters: await Promise.all(ds.filters.map(resolveFilter)),
  };
}

/** Lay cac cot theo danh sach khoa (giu thu tu); rong = cot hien mac dinh */
export function pickColumns(ds: ExportDataset, keys: string[] | null | undefined): DatasetColumnMeta[] {
  if (!keys || keys.length === 0) return ds.columns.filter((c) => c.defaultVisible);
  const byKey = new Map(ds.columns.map((c) => [c.key, c]));
  const picked = keys.map((k) => byKey.get(k)).filter((c): c is DatasetColumnMeta => !!c);
  return picked.length ? picked : ds.columns.filter((c) => c.defaultVisible);
}

/** Lay gia tri bo loc tu query string theo dinh nghia cua bo du lieu */
export function filterValuesFrom(ds: ExportDataset, sp: URLSearchParams | Record<string, string | undefined>): DatasetFilterValues {
  const get = (k: string): string | null | undefined => (sp instanceof URLSearchParams ? sp.get(k) : sp[k]);
  const out: DatasetFilterValues = {};
  for (const f of ds.filters) {
    const v = get(f.name);
    if (v) out[f.name] = v;
  }
  // Bo loc phu khong khai bao nhung bo du lieu ho tro (vd employee_id)
  for (const extra of ['employee_id']) {
    const v = get(extra);
    if (v) out[extra] = v;
  }
  return out;
}

/** Mo ta bo loc da ap dung (dong phu de cua file xuat) */
export async function describeFilters(ds: ExportDataset, values: DatasetFilterValues): Promise<string> {
  const metas = await Promise.all(ds.filters.filter((f) => values[f.name]).map(resolveFilter));
  const parts = metas.map((m) => {
    const raw = values[m.name];
    const label = m.options?.find((o) => String(o.value) === raw)?.label ?? raw;
    return `${m.label}: ${label}`;
  });
  return parts.length ? `Bộ lọc — ${parts.join(' · ')}` : 'Không áp dụng bộ lọc';
}

/** Sap xep dong theo cot */
export function sortRows(rows: DatasetRow[], column: string | null | undefined, direction: 'asc' | 'desc' = 'asc'): DatasetRow[] {
  if (!column) return rows;
  const dir = direction === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[column];
    const y = b[column];
    if (x === y) return 0;
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    const nx = Number(x);
    const ny = Number(y);
    if (Number.isFinite(nx) && Number.isFinite(ny) && typeof x !== 'string') return (nx - ny) * dir;
    return String(x).localeCompare(String(y), 'vi', { numeric: true }) * dir;
  });
}

/** Chay bo du lieu de xem truoc / xem bao cao */
export async function runDataset(
  ds: ExportDataset,
  user: SessionUser,
  filters: DatasetFilterValues,
  columns: string[] | null,
  sort: { column: string | null; direction: 'asc' | 'desc' } = { column: null, direction: 'asc' },
  limit = 500,
): Promise<ReportRunResult> {
  const cols = pickColumns(ds, columns);
  const all = sortRows(await ds.fetch(filters, user), sort.column, sort.direction);
  const rows = all.slice(0, limit).map((r) => {
    const out: DatasetRow = {};
    for (const c of cols) out[c.key] = r[c.key] ?? null;
    return out;
  });
  return { columns: cols, rows, total: all.length, truncated: all.length > limit };
}
