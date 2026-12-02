/**
 * Kieu du lieu cua bo may tinh phep nam theo chinh sach (thuan TypeScript, khong phu thuoc server).
 */

/** Cach cap phep: cap toan bo dau nam | cong don 1/12 moi thang */
export const ACCRUAL_METHODS = ['upfront', 'monthly'] as const;
export type AccrualMethod = (typeof ACCRUAL_METHODS)[number];

/** Thoi diem ghi nhan phan phep cua 1 thang (chi voi cong don theo thang) */
export const ACCRUAL_TIMINGS = ['month_start', 'month_end'] as const;
export type AccrualTiming = (typeof ACCRUAL_TIMINGS)[number];

/** Moc tinh tham nien: het ngay 31/12 nam truoc | tung thang theo ngay ky niem vao lam */
export const SENIORITY_BASES = ['year_start', 'anniversary'] as const;
export type SeniorityBasis = (typeof SENIORITY_BASES)[number];

/** Quy tac tinh 1 thang lam viec khi lam chua tron thang */
export const MONTH_COUNT_RULES = ['half_workdays', 'min_days', 'full_month'] as const;
export type MonthCountRule = (typeof MONTH_COUNT_RULES)[number];

/** Lam tron so ngay phep: 0,1 ngay | 0,5 ngay | 1 ngay */
export const ROUNDING_MODES = ['none', 'half', 'whole'] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

/** Tham so chinh sach phep (khop cot bang leave_accrual_policies) */
export interface AccrualPolicy {
  /** So ngay phep co ban/nam: 12 | 14 | 16 (khoan 1 Dieu 113 BLLD 2019) */
  base_days: number;
  accrual_method: AccrualMethod;
  accrual_timing: AccrualTiming;
  seniority_enabled: boolean;
  /** Cu du N nam lam viec ... */
  seniority_step_years: number;
  /** ... thi duoc cong them X ngay */
  seniority_bonus_days: number;
  seniority_basis: SeniorityBasis;
  /** Tinh theo ty le so thang lam viec khi vao lam / nghi viec giua nam */
  proration_enabled: boolean;
  month_count_rule: MonthCountRule;
  /** So ngay cong toi thieu (quy tac min_days) */
  month_min_days: number;
  /** Thoi gian thu viec duoc tinh de huong phep */
  probation_accrues: boolean;
  /** Duoc su dung phep trong thoi gian thu viec */
  probation_usable: boolean;
  rounding: RoundingMode;
  carry_over_enabled: boolean;
  carry_over_max_days: number;
  /** Han dung phep chuyen sang (thang/ngay cua nam sau); null = khong het han */
  carry_over_expiry_month: number | null;
  carry_over_expiry_day: number | null;
  /** Nghi khong luong vuot muc bi tru khoi thoi gian lam viec */
  unpaid_reduces_service: boolean;
  /** So ngay nghi khong luong cong don/nam van duoc coi la thoi gian lam viec */
  unpaid_grace_days: number;
  allow_negative: boolean;
  /** So ngay toi da duoc ung truoc (so du am) */
  max_negative_days: number;
}

/** Thong tin nhan vien dau vao */
export interface PolicyEmployee {
  hire_date: string;
  /** Ngay nghi viec (neu co) */
  end_date?: string | null;
  /** Ngay ket thuc thu viec (neu co) */
  probation_end?: string | null;
  /** Dieu chinh tham nien (thang, co the am): vd thoi gian cong tac duoc cong nhan */
  service_adjustment_months?: number;
  /** So ngay nghi khong luong da duyet theo thang: { 'YYYY-MM': so ngay } */
  unpaid_leave?: Record<string, number>;
}

/** So lieu quy phep hien co (bang leave_balances) - tuy chon */
export interface BalanceLedger {
  /** Phep nam truoc chuyen sang (da tru phan het han neu da xu ly) */
  carried_over_days?: number;
  /** Phan phep chuyen sang da bi huy do het han */
  carry_over_expired_days?: number;
  carry_over_expires_on?: string | null;
  /** Da xu ly het han phep chuyen sang */
  carry_over_processed?: boolean;
  adjustment_days?: number;
  used_days?: number;
  /** So ngay da dung co ngay bat dau <= han phep chuyen sang */
  used_before_expiry?: number;
  /** Don dang cho duyet */
  pending_days?: number;
}

export interface EngineOptions {
  /** Ngay lam viec trong tuan (ISO: 1 = Thu 2 ... 7 = Chu nhat). Mac dinh Thu 2 - Thu 6 */
  workWeekdays?: number[];
}

export type LineTone = 'normal' | 'positive' | 'warning';

/** 1 dong giai thich de doc */
export interface ExplanationLine {
  text: string;
  /** Can cu phap ly */
  legal?: string;
  tone: LineTone;
}

/** Chi tiet tung thang trong nam */
export interface MonthDetail {
  month: number;
  label: string;
  employed: boolean;
  counted: boolean;
  /** Ly do tinh / khong tinh thang */
  note: string;
  normalDays: number;
  workedDays: number;
  unpaidExcessDays: number;
  /** Bi loai chi vi nghi khong luong vuot muc */
  excludedByUnpaid: boolean;
  seniorityYears: number;
  bonusDays: number;
  /** Phan phep cua thang = (co ban + tham nien) / 12 neu thang duoc tinh */
  credit: number;
  /** Phep tich luy tinh den cuoi thang (da lam tron, theo cach cap phep) */
  accrued: number;
  /** Phep chuyen sang con dung duoc o cuoi thang */
  carryAvailable: number;
  /** Tong co the dung (chua tru ngay da nghi) = tich luy + chuyen sang + dieu chinh */
  totalAvailable: number;
}

export interface CarryOverInfo {
  /** Phep chuyen sang hien con (theo so lieu) */
  days: number;
  expiresOn: string | null;
  /** Da huy do het han (da xu ly) */
  expiredDays: number;
  /** Se bi huy neu khong dung truoc han (hoac cho xu ly neu da qua han) */
  expiringDays: number;
  /** Da qua han nhung chua chay xu ly */
  pendingExpiry: boolean;
  /** Phan con dung duoc tai ngay xem */
  usable: number;
}

export interface EntitlementBreakdown {
  year: number;
  asOf: string;
  baseDays: number;
  countedMonths: number;
  employedMonths: number;
  /** Tham nien tinh tai moc cua nam (cuoi nam neu theo ngay ky niem) */
  seniorityYears: number;
  seniorityMonths: number;
  /** Ngay tang them theo tham nien (muc cao nhat trong nam) */
  seniorityBonusDays: number;
  /** Tong chua lam tron */
  annualRaw: number;
  /** Phep duoc huong ca nam (da lam tron) */
  annualEntitlement: number;
  /** Phep da tich luy den ngay xem */
  accruedToDate: number;
  carryOver: CarryOverInfo;
  adjustmentDays: number;
  usedDays: number;
  pendingDays: number;
  /** = tich luy + chuyen sang con dung + dieu chinh - da dung */
  balance: number;
  /** Dang khoa do thu viec (so ngay bi khoa) */
  probationLockedDays: number;
  probationUsableFrom: string | null;
  /** So ngay duoc phep ung them (so du am) */
  borrowableDays: number;
  /** Co the dung ngay = so du - don cho duyet - phan bi khoa (khong tinh ung truoc) */
  usableNow: number;
  isNegative: boolean;
  months: MonthDetail[];
  lines: ExplanationLine[];
}

/** Ket qua ket chuyen cuoi nam cho 1 nhan vien */
export interface RolloverResult {
  remaining: number;
  carry: number;
  forfeited: number;
  expiresOn: string | null;
}
