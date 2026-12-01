import { z } from 'zod';
import {
  optionalDate,
  optionalId,
  optionalMoney,
  optionalString,
  requiredDate,
  requiredId,
  requiredString,
} from '@/lib/validation';
import { ASSET_CONDITIONS, ASSET_STATUSES } from '@/types';

export const assetCategorySchema = z.object({
  code: requiredString('Mã loại tài sản', 30).transform((v) => v.toUpperCase()),
  name: requiredString('Tên loại tài sản', 150),
  depreciation_months: z
    .union([z.coerce.number().int().min(1, 'Số tháng khấu hao phải lớn hơn 0').max(600), z.null(), z.undefined(), z.literal('')]).optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  description: optionalString(255),
});
export type AssetCategoryInput = z.infer<typeof assetCategorySchema>;

export const assetSchema = z.object({
  /** Bo trong de tu sinh ma TS0001 */
  asset_code: optionalString(30).transform((v) => (v ? v.toUpperCase() : null)),
  name: requiredString('Tên tài sản', 255),
  category_id: optionalId(),
  serial_no: optionalString(100),
  brand: optionalString(100),
  model: optionalString(100),
  purchase_date: optionalDate(),
  purchase_price: optionalMoney(),
  warranty_until: optionalDate(),
  supplier: optionalString(150),
  department_id: optionalId(),
  /** Chi cho phep chon cac trang thai khong lien quan cap phat */
  status: z.enum(ASSET_STATUSES).default('available'),
  asset_condition: z.enum(ASSET_CONDITIONS).default('new'),
  note: optionalString(5000),
});
export type AssetInput = z.infer<typeof assetSchema>;

export const assetAssignSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  assigned_date: requiredDate('Ngày cấp phát'),
  expected_return_date: optionalDate(),
  condition_on_assign: z.enum(ASSET_CONDITIONS, { error: 'Vui lòng chọn tình trạng' }),
  note: optionalString(500),
});
export type AssetAssignInput = z.infer<typeof assetAssignSchema>;

export const assetReturnSchema = z.object({
  returned_date: requiredDate('Ngày thu hồi'),
  condition_on_return: z.enum(ASSET_CONDITIONS, { error: 'Vui lòng chọn tình trạng' }),
  note: optionalString(500),
});
export type AssetReturnInput = z.infer<typeof assetReturnSchema>;
