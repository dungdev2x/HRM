import type { DateTimeString } from './common';

export const POINT_SOURCES = [
  'attendance_on_time',
  'attendance_streak',
  'kudos_received',
  'training_completed',
  'employee_of_month',
  'manual',
  'redemption',
  'redemption_refund',
] as const;
export type PointSource = (typeof POINT_SOURCES)[number];
export const POINT_SOURCE_LABELS: Record<PointSource, string> = {
  attendance_on_time: 'Đi làm đúng giờ',
  attendance_streak: 'Chuỗi ngày đúng giờ',
  kudos_received: 'Được ghi nhận',
  training_completed: 'Hoàn thành đào tạo',
  employee_of_month: 'Nhân viên của tháng',
  manual: 'Điều chỉnh thủ công',
  redemption: 'Đổi quà',
  redemption_refund: 'Hoàn điểm đổi quà',
};

/** Ban ghi bang points_ledger */
export interface PointsEntry {
  id: number;
  employee_id: number;
  points: number;
  reason: string;
  source_type: PointSource;
  source_key: string;
  created_by: number | null;
  created_at: DateTimeString;
}

export interface PointsEntryWithName extends PointsEntry {
  employee_name: string;
  employee_code: string;
}

/** Ban ghi bang reward_items */
export interface RewardItem {
  id: number;
  name: string;
  description: string | null;
  image_url: string | null;
  points_cost: number;
  stock: number | null;
  is_active: boolean;
  sort_order: number;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export const REDEMPTION_STATUSES = ['pending', 'approved', 'delivered', 'rejected', 'cancelled'] as const;
export type RedemptionStatus = (typeof REDEMPTION_STATUSES)[number];
export const REDEMPTION_STATUS_LABELS: Record<RedemptionStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  delivered: 'Đã trao quà',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
};

/** Ban ghi bang reward_redemptions kem ten */
export interface RewardRedemption {
  id: number;
  employee_id: number;
  reward_item_id: number;
  points_cost: number;
  status: RedemptionStatus;
  note: string | null;
  handled_by: number | null;
  handled_at: DateTimeString | null;
  created_at: DateTimeString;
  employee_name: string;
  employee_code: string;
  item_name: string;
  handler_name: string | null;
}

export interface LeaderboardRow {
  employee_id: number;
  full_name: string;
  department_name: string | null;
  points: number;
}

/** Quy tac kiem diem (hien thi cho nhan vien) */
export interface PointsRules {
  on_time_day: number;
  streak_bonus_days: number;
  streak_bonus: number;
  kudos_received: number;
  training_completed: number;
  employee_of_month: number;
}

export interface SyncResult {
  inserted: number;
  from: string;
  to: string;
}
