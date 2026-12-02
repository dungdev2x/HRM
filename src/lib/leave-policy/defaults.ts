import type { AccrualMethod, AccrualPolicy, AccrualTiming, MonthCountRule, RoundingMode, SeniorityBasis } from './types';

/**
 * Chinh sach mac dinh theo Bo luat Lao dong 2019 (Dieu 113, 114)
 * va Nghi dinh 145/2020/ND-CP (Dieu 65, 66).
 */
export const LEGAL_DEFAULT_POLICY: AccrualPolicy = {
  base_days: 12,
  accrual_method: 'upfront',
  accrual_timing: 'month_end',
  seniority_enabled: true,
  seniority_step_years: 5,
  seniority_bonus_days: 1,
  seniority_basis: 'anniversary',
  proration_enabled: true,
  month_count_rule: 'half_workdays',
  month_min_days: 15,
  probation_accrues: true,
  probation_usable: false,
  rounding: 'whole',
  carry_over_enabled: true,
  carry_over_max_days: 5,
  carry_over_expiry_month: 3,
  carry_over_expiry_day: 31,
  unpaid_reduces_service: true,
  unpaid_grace_days: 22,
  allow_negative: false,
  max_negative_days: 0,
};

/** Can cu phap ly (trich dan ngan, dung trong dong giai thich va trang cau hinh) */
export const LEGAL_REFS = {
  base: 'Khoản 1 Điều 113 BLLĐ 2019',
  prorate: 'Khoản 2 Điều 113 BLLĐ 2019; khoản 1 Điều 66 NĐ 145/2020',
  monthRule: 'Khoản 2 Điều 66 NĐ 145/2020',
  rounding: 'Khoản 1 Điều 66 NĐ 145/2020',
  seniority: 'Điều 114 BLLĐ 2019',
  workTime: 'Điều 65 NĐ 145/2020',
  payout: 'Khoản 3 Điều 113 BLLĐ 2019',
  combine: 'Khoản 4 Điều 113 BLLĐ 2019',
} as const;

export const ACCRUAL_METHOD_LABELS: Record<AccrualMethod, string> = {
  upfront: 'Cấp toàn bộ đầu năm',
  monthly: 'Cộng dồn hằng tháng (1/12 mỗi tháng)',
};

export const ACCRUAL_TIMING_LABELS: Record<AccrualTiming, string> = {
  month_start: 'Ghi nhận đầu tháng (ngày 01)',
  month_end: 'Ghi nhận khi hết tháng',
};

export const SENIORITY_BASIS_LABELS: Record<SeniorityBasis, string> = {
  year_start: 'Tính đến hết 31/12 năm trước (cố định cả năm)',
  anniversary: 'Tăng từ tháng đủ năm thâm niên (theo ngày vào làm)',
};

export const MONTH_COUNT_RULE_LABELS: Record<MonthCountRule, string> = {
  half_workdays: 'Làm việc ≥ 50% ngày công của tháng (theo luật)',
  min_days: 'Làm việc tối thiểu số ngày công cấu hình',
  full_month: 'Chỉ tính tháng làm việc trọn vẹn',
};

export const ROUNDING_LABELS: Record<RoundingMode, string> = {
  whole: 'Làm tròn đến 1 ngày (≥ 0,5 làm tròn lên, theo luật)',
  half: 'Làm tròn đến 0,5 ngày',
  none: 'Không làm tròn (giữ 1 chữ số thập phân)',
};
