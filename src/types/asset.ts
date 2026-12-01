import type { DateString, Timestamps } from './common';

/** Ban ghi bang asset_categories */
export interface AssetCategory extends Timestamps {
  id: number;
  code: string;
  name: string;
  depreciation_months: number | null;
  description: string | null;
}

export const ASSET_STATUSES = ['available', 'assigned', 'maintenance', 'broken', 'retired'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  available: 'Sẵn sàng',
  assigned: 'Đang cấp phát',
  maintenance: 'Đang bảo trì',
  broken: 'Hỏng',
  retired: 'Thanh lý',
};

export const ASSET_CONDITIONS = ['new', 'good', 'fair', 'poor'] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];
export const ASSET_CONDITION_LABELS: Record<AssetCondition, string> = {
  new: 'Mới',
  good: 'Tốt',
  fair: 'Trung bình',
  poor: 'Kém',
};

/** Ban ghi bang assets */
export interface Asset extends Timestamps {
  id: number;
  asset_code: string;
  name: string;
  category_id: number | null;
  serial_no: string | null;
  brand: string | null;
  model: string | null;
  purchase_date: DateString | null;
  purchase_price: number | null;
  warranty_until: DateString | null;
  supplier: string | null;
  department_id: number | null;
  status: AssetStatus;
  asset_condition: AssetCondition;
  current_holder_id: number | null;
  note: string | null;
}

export interface AssetWithNames extends Asset {
  category_name: string | null;
  department_name: string | null;
  holder_name: string | null;
  holder_code: string | null;
}

/** Ban ghi bang asset_assignments (lich su cap phat) */
export interface AssetAssignment extends Timestamps {
  id: number;
  asset_id: number;
  employee_id: number;
  assigned_date: DateString;
  expected_return_date: DateString | null;
  returned_date: DateString | null;
  condition_on_assign: AssetCondition;
  condition_on_return: AssetCondition | null;
  note: string | null;
  assigned_by: number | null;
}

export interface AssetAssignmentWithNames extends AssetAssignment {
  asset_code: string;
  asset_name: string;
  employee_code: string;
  employee_name: string;
}

export interface AssetCategoryWithStats extends AssetCategory {
  asset_count: number;
}

/** Thong tin khau hao duong thang */
export interface AssetDepreciation {
  months_used: number;
  depreciation_months: number;
  monthly_depreciation: number;
  accumulated_depreciation: number;
  current_value: number;
}
