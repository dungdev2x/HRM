import 'server-only';
import { execute, insertRow, query, queryOne, updateRow } from '@/lib/db';
import { AppError, ForbiddenError, NotFoundError } from '@/lib/errors';
import { canUseDataset, getDataset, runDataset } from '@/lib/export/datasets';
import type { ExportDataset } from '@/lib/export/dataset-types';
import { can } from '@/lib/permissions';
import type { SessionUser } from '@/types';
import type { DatasetFilterValues, ReportRunResult, SavedReport, SavedReportWithOwner } from '@/types/report';
import type { ReportPreviewInput, SavedReportInput } from '@/validations/report';

/**
 * BAO CAO TU TAO: nguoi dung chon bo du lieu, cot, bo loc, sap xep va luu lai.
 * - Bao cao rieng: chi chu so huu thay.
 * - Bao cao chia se (can quyen reports:manage): moi nguoi co quyen dung bo du lieu deu thay.
 * Du lieu luon duoc loc theo quyen cua NGUOI XEM (khong phai nguoi tao).
 */

interface SavedReportRow extends Omit<SavedReport, 'columns' | 'filters'> {
  columns: string[] | string;
  filters: DatasetFilterValues | string;
  owner_name: string | null;
}

function parse(row: SavedReportRow): SavedReportWithOwner {
  const columns = typeof row.columns === 'string' ? (JSON.parse(row.columns) as string[]) : row.columns;
  const filters = typeof row.filters === 'string' ? (JSON.parse(row.filters) as DatasetFilterValues) : row.filters;
  return { ...row, columns, filters, dataset_title: getDataset(row.dataset_key)?.title ?? row.dataset_key };
}

// CAST JSON -> utf8mb4: giu nguyen tieng Viet trong gia tri bo loc
const SELECT = `SELECT r.id, r.name, r.description, r.dataset_key, r.sort_column, r.sort_direction, r.is_shared, r.owner_user_id,
    r.created_at, r.updated_at,
    CAST(r.columns AS CHAR CHARACTER SET utf8mb4) AS columns, CAST(r.filters AS CHAR CHARACTER SET utf8mb4) AS filters,
    u.full_name AS owner_name
  FROM saved_reports r LEFT JOIN users u ON u.id = r.owner_user_id`;

function requireDataset(key: string, user: SessionUser): ExportDataset {
  const ds = getDataset(key);
  if (!ds) throw new AppError('Bộ dữ liệu không tồn tại', 422, { dataset_key: ['Bộ dữ liệu không tồn tại'] });
  if (!canUseDataset(user, ds)) throw new ForbiddenError('Bạn không có quyền dùng bộ dữ liệu này');
  return ds;
}

const canManageReports = (user: SessionUser): boolean => can(user.role, 'reports', 'manage');

/** Bao cao cua toi + bao cao duoc chia se ma toi dung duoc bo du lieu */
export async function listSavedReports(user: SessionUser): Promise<SavedReportWithOwner[]> {
  const rows = await query<SavedReportRow>(`${SELECT} WHERE r.owner_user_id = ? OR r.is_shared = 1 ORDER BY r.updated_at DESC`, [user.id]);
  return rows
    .map(parse)
    .filter((r) => {
      const ds = getDataset(r.dataset_key);
      return !!ds && canUseDataset(user, ds);
    });
}

export async function getSavedReport(id: number, user: SessionUser): Promise<SavedReportWithOwner> {
  const row = await queryOne<SavedReportRow>(`${SELECT} WHERE r.id = ?`, [id]);
  if (!row) throw new NotFoundError('Báo cáo');
  const report = parse(row);
  if (report.owner_user_id !== user.id && !report.is_shared && !canManageReports(user)) throw new ForbiddenError();
  requireDataset(report.dataset_key, user);
  return report;
}

export function canEditReport(report: SavedReport, user: SessionUser): boolean {
  return report.owner_user_id === user.id || canManageReports(user);
}

function rowData(input: SavedReportInput, user: SessionUser): Record<string, unknown> {
  if (input.is_shared && !canManageReports(user)) {
    throw new AppError('Bạn không có quyền chia sẻ báo cáo cho người khác', 422, { is_shared: ['Cần quyền quản lý báo cáo'] });
  }
  const ds = requireDataset(input.dataset_key, user);
  const valid = new Set(ds.columns.map((c) => c.key));
  const columns = input.columns.filter((c) => valid.has(c));
  if (columns.length === 0) throw new AppError('Chọn ít nhất 1 cột hợp lệ', 422, { columns: ['Chọn ít nhất 1 cột'] });
  return {
    name: input.name,
    description: input.description,
    dataset_key: input.dataset_key,
    columns: JSON.stringify(columns),
    filters: JSON.stringify(input.filters),
    sort_column: input.sort_column && valid.has(input.sort_column) ? input.sort_column : null,
    sort_direction: input.sort_direction,
    is_shared: input.is_shared,
  };
}

export async function createSavedReport(input: SavedReportInput, user: SessionUser): Promise<number> {
  return insertRow('saved_reports', { ...rowData(input, user), owner_user_id: user.id });
}

export async function updateSavedReport(id: number, input: SavedReportInput, user: SessionUser): Promise<void> {
  const report = await getSavedReport(id, user);
  if (!canEditReport(report, user)) throw new ForbiddenError('Chỉ người tạo mới được sửa báo cáo');
  await updateRow('saved_reports', id, rowData(input, user));
}

export async function deleteSavedReport(id: number, user: SessionUser): Promise<void> {
  const report = await getSavedReport(id, user);
  if (!canEditReport(report, user)) throw new ForbiddenError('Chỉ người tạo mới được xóa báo cáo');
  await execute('DELETE FROM saved_reports WHERE id = ?', [id]);
}

/** Xem truoc (trinh tao bao cao) */
export async function previewReport(input: ReportPreviewInput, user: SessionUser, limit = 50): Promise<ReportRunResult> {
  const ds = requireDataset(input.dataset_key, user);
  return runDataset(ds, user, input.filters, input.columns, { column: input.sort_column, direction: input.sort_direction }, limit);
}

/** Chay bao cao da luu; overrides ghi de bo loc da luu (vd bo loc tren trang xem) */
export async function runSavedReport(
  id: number,
  user: SessionUser,
  overrides: DatasetFilterValues | null = null,
  limit = 1000,
): Promise<{ report: SavedReportWithOwner; result: ReportRunResult; filters: DatasetFilterValues }> {
  const report = await getSavedReport(id, user);
  const ds = requireDataset(report.dataset_key, user);
  const filters = overrides ?? report.filters;
  const result = await runDataset(ds, user, filters, report.columns, { column: report.sort_column, direction: report.sort_direction }, limit);
  return { report, result, filters };
}
