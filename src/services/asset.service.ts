import 'server-only';
import { generateSequentialCode } from '@/lib/codes';
import {
  deleteRow,
  execute,
  insertRow,
  paginate,
  query,
  queryOne,
  queryScalar,
  transaction,
  updateRow,
  WhereBuilder,
} from '@/lib/db';
import { AppError, ConflictError, NotFoundError } from '@/lib/errors';
import { todayString } from '@/lib/format';
import { notifyEmployee } from '@/lib/notify';
import type {
  AssetAssignmentWithNames,
  AssetCategory,
  AssetCategoryWithStats,
  AssetDepreciation,
  AssetStatus,
  AssetWithNames,
  Paginated,
  SelectOption,
  SessionUser,
} from '@/types';
import type { AssetAssignInput, AssetCategoryInput, AssetInput, AssetReturnInput } from '@/validations/asset';

/* ============================================================
 * Loai tai san
 * ============================================================ */

export async function listAssetCategories(search?: string): Promise<AssetCategoryWithStats[]> {
  const w = new WhereBuilder();
  w.like(['c.code', 'c.name'], search);
  return query<AssetCategoryWithStats>(
    `SELECT c.*, (SELECT COUNT(*) FROM assets a WHERE a.category_id = c.id) AS asset_count
     FROM asset_categories c ${w.sql()} ORDER BY c.name`,
    w.params,
  );
}

export async function getAssetCategory(id: number): Promise<AssetCategory> {
  const row = await queryOne<AssetCategory>('SELECT * FROM asset_categories WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Loại tài sản');
  return row;
}

export async function createAssetCategory(input: AssetCategoryInput): Promise<number> {
  return insertRow('asset_categories', { ...input });
}

export async function updateAssetCategory(id: number, input: AssetCategoryInput): Promise<void> {
  await getAssetCategory(id);
  await updateRow('asset_categories', id, { ...input });
}

export async function deleteAssetCategory(id: number): Promise<void> {
  await getAssetCategory(id);
  const used = Number((await queryScalar<number>('SELECT COUNT(*) FROM assets WHERE category_id = ?', [id])) ?? 0);
  if (used > 0) throw new ConflictError(`Loại tài sản đang có ${used} tài sản, không thể xóa`);
  await deleteRow('asset_categories', id);
}

export async function assetCategoryOptions(): Promise<SelectOption[]> {
  const rows = await query<{ id: number; name: string }>('SELECT id, name FROM asset_categories ORDER BY name');
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

/* ============================================================
 * Tai san
 * ============================================================ */

const SELECT_ASSET = `
  SELECT a.*, c.name AS category_name, d.name AS department_name,
    h.full_name AS holder_name, h.employee_code AS holder_code
  FROM assets a
  LEFT JOIN asset_categories c ON c.id = a.category_id
  LEFT JOIN departments d ON d.id = a.department_id
  LEFT JOIN employees h ON h.id = a.current_holder_id`;

export interface AssetFilter {
  search?: string;
  status?: string;
  category_id?: string;
  department_id?: string;
  /** Chi lay tai san nhan vien nay dang giu */
  holder_id?: number;
}

export async function listAssets(filter: AssetFilter, page: number, pageSize: number): Promise<Paginated<AssetWithNames>> {
  const w = new WhereBuilder();
  w.like(['a.asset_code', 'a.name', 'a.serial_no', 'h.full_name'], filter.search);
  w.add('a.status = ?', filter.status);
  w.add('a.category_id = ?', filter.category_id ? Number(filter.category_id) : undefined);
  w.add('a.department_id = ?', filter.department_id ? Number(filter.department_id) : undefined);
  if (filter.holder_id !== undefined) w.raw('a.current_holder_id = ?', filter.holder_id);
  return paginate<AssetWithNames>(
    `${SELECT_ASSET} ${w.sql()} ORDER BY a.asset_code`,
    `SELECT COUNT(*) FROM assets a LEFT JOIN employees h ON h.id = a.current_holder_id ${w.sql()}`,
    w.params,
    page,
    pageSize,
  );
}

export async function getAsset(id: number): Promise<AssetWithNames> {
  const row = await queryOne<AssetWithNames>(`${SELECT_ASSET} WHERE a.id = ?`, [id]);
  if (!row) throw new NotFoundError('Tài sản');
  return row;
}

export async function listAssetAssignments(filter: { asset_id?: number; employee_id?: number }): Promise<AssetAssignmentWithNames[]> {
  const w = new WhereBuilder();
  w.add('aa.asset_id = ?', filter.asset_id);
  w.add('aa.employee_id = ?', filter.employee_id);
  return query<AssetAssignmentWithNames>(
    `SELECT aa.*, a.asset_code, a.name AS asset_name, e.employee_code, e.full_name AS employee_name
     FROM asset_assignments aa
     JOIN assets a ON a.id = aa.asset_id
     JOIN employees e ON e.id = aa.employee_id
     ${w.sql()} ORDER BY aa.assigned_date DESC, aa.id DESC`,
    w.params,
  );
}

/** Trang thai cap phat chi duoc thay doi qua nghiep vu cap phat / thu hoi */
function sanitizeStatus(requested: AssetStatus, current: AssetStatus | null): AssetStatus {
  if (current === 'assigned') return 'assigned';
  if (requested === 'assigned') {
    throw new AppError('Hãy dùng chức năng "Cấp phát" để giao tài sản cho nhân viên', 422, { status: ['Không thể chọn trực tiếp'] });
  }
  return requested;
}

export async function createAsset(input: AssetInput): Promise<number> {
  const code = input.asset_code ?? (await generateSequentialCode('TS', 'assets', 'asset_code'));
  return insertRow('assets', { ...input, asset_code: code, status: sanitizeStatus(input.status, null) });
}

export async function updateAsset(id: number, input: AssetInput): Promise<void> {
  const current = await getAsset(id);
  await updateRow('assets', id, {
    ...input,
    asset_code: input.asset_code ?? current.asset_code,
    status: sanitizeStatus(input.status, current.status),
  });
}

export async function deleteAsset(id: number): Promise<void> {
  const asset = await getAsset(id);
  if (asset.status === 'assigned') throw new ConflictError('Tài sản đang được cấp phát, hãy thu hồi trước khi xóa');
  await deleteRow('assets', id);
}

export async function assignAsset(id: number, input: AssetAssignInput, user: SessionUser): Promise<number> {
  const asset = await getAsset(id);
  if (asset.status !== 'available') throw new AppError(`Tài sản đang ở trạng thái không thể cấp phát`, 409);
  const emp = await queryOne<{ id: number }>(
    "SELECT id FROM employees WHERE id = ? AND deleted_at IS NULL AND status NOT IN ('resigned','terminated')",
    [input.employee_id],
  );
  if (!emp) throw new NotFoundError('Nhân viên');
  const assignmentId = await transaction(async (conn) => {
    const newId = await insertRow(
      'asset_assignments',
      {
        asset_id: id,
        employee_id: input.employee_id,
        assigned_date: input.assigned_date,
        expected_return_date: input.expected_return_date,
        condition_on_assign: input.condition_on_assign,
        note: input.note,
        assigned_by: user.id,
      },
      conn,
    );
    await execute(
      `UPDATE assets SET status = 'assigned', current_holder_id = ?, asset_condition = ? WHERE id = ?`,
      [input.employee_id, input.condition_on_assign, id],
      conn,
    );
    return newId;
  });
  await notifyEmployee(input.employee_id, {
    title: 'Bạn được cấp phát tài sản',
    message: `${asset.asset_code} - ${asset.name}`,
    link: `/assets/${id}`,
    type: 'info',
  });
  return assignmentId;
}

export async function returnAsset(id: number, input: AssetReturnInput): Promise<void> {
  const asset = await getAsset(id);
  if (asset.status !== 'assigned') throw new AppError('Tài sản hiện không được cấp phát', 409);
  const open = await queryOne<{ id: number; assigned_date: string }>(
    'SELECT id, assigned_date FROM asset_assignments WHERE asset_id = ? AND returned_date IS NULL ORDER BY id DESC LIMIT 1',
    [id],
  );
  if (open && input.returned_date < open.assigned_date.slice(0, 10)) {
    throw new AppError('Ngày thu hồi không được trước ngày cấp phát', 422, { returned_date: ['Ngày thu hồi không hợp lệ'] });
  }
  const nextStatus: AssetStatus = input.condition_on_return === 'poor' ? 'broken' : 'available';
  await transaction(async (conn) => {
    if (open) {
      await execute(
        `UPDATE asset_assignments SET returned_date = ?, condition_on_return = ?,
           note = CASE WHEN ? IS NULL THEN note ELSE CONCAT(COALESCE(note, ''), IF(note IS NULL, '', ' | '), ?) END
         WHERE id = ?`,
        [input.returned_date, input.condition_on_return, input.note, input.note, open.id],
        conn,
      );
    }
    await execute(
      'UPDATE assets SET status = ?, current_holder_id = NULL, asset_condition = ? WHERE id = ?',
      [nextStatus, input.condition_on_return, id],
      conn,
    );
  });
}

/** Tinh khau hao duong thang; null neu thieu du lieu */
export function calculateDepreciation(
  purchasePrice: number | null,
  purchaseDate: string | null,
  depreciationMonths: number | null,
  asOf: string = todayString(),
): AssetDepreciation | null {
  if (!purchasePrice || !purchaseDate || !depreciationMonths) return null;
  const [py, pm, pd] = purchaseDate.slice(0, 10).split('-').map(Number);
  const [ay, am, ad] = asOf.slice(0, 10).split('-').map(Number);
  let months = (ay - py) * 12 + (am - pm);
  if (ad < pd) months -= 1;
  const monthsUsed = Math.max(0, Math.min(months, depreciationMonths));
  const monthly = purchasePrice / depreciationMonths;
  const accumulated = Math.round(monthly * monthsUsed);
  return {
    months_used: monthsUsed,
    depreciation_months: depreciationMonths,
    monthly_depreciation: Math.round(monthly),
    accumulated_depreciation: accumulated,
    current_value: Math.max(0, Math.round(purchasePrice - accumulated)),
  };
}

/** Thong ke so luong tai san theo trang thai */
export async function assetStatusCounts(): Promise<Record<AssetStatus, number>> {
  const rows = await query<{ status: AssetStatus; total: number }>('SELECT status, COUNT(*) AS total FROM assets GROUP BY status');
  const result: Record<AssetStatus, number> = { available: 0, assigned: 0, maintenance: 0, broken: 0, retired: 0 };
  for (const r of rows) result[r.status] = Number(r.total);
  return result;
}
