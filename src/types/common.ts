/** Kieu ngay dang chuoi 'YYYY-MM-DD' (mysql2 cau hinh dateStrings) */
export type DateString = string;
/** Kieu ngay gio dang chuoi 'YYYY-MM-DD HH:mm:ss' */
export type DateTimeString = string;
/** Kieu gio dang chuoi 'HH:mm:ss' */
export type TimeString = string;

/** Cot thoi gian chung cua cac bang */
export interface Timestamps {
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

/** Trang thai phe duyet dung chung cho cac loai don */
export const APPROVAL_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];
export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
};

export const GENDERS = ['male', 'female', 'other'] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_LABELS: Record<Gender, string> = {
  male: 'Nam',
  female: 'Nữ',
  other: 'Khác',
};

export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'intern', 'contractor'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Toàn thời gian',
  part_time: 'Bán thời gian',
  intern: 'Thực tập sinh',
  contractor: 'Cộng tác viên',
};

/** Phuong phap tinh thue TNCN cho thu nhap tu tien luong, tien cong */
export const PIT_METHODS = ['progressive', 'flat_10', 'none'] as const;
export type PitMethod = (typeof PIT_METHODS)[number];
export const PIT_METHOD_LABELS: Record<PitMethod, string> = {
  progressive: 'Lũy tiến từng phần (HĐLĐ từ 3 tháng)',
  flat_10: 'Khấu trừ 10% (không HĐLĐ / HĐ dưới 3 tháng)',
  none: 'Không khấu trừ (có cam kết 08/CK-TNCN)',
};

/** Tham so phan trang / tim kiem chung */
export interface ListQuery {
  page: number;
  pageSize: number;
  search?: string;
  sort?: string;
  order?: 'asc' | 'desc';
}

/** Ket qua phan trang */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Dinh dang phan hoi API thanh cong */
export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
}

/** Dinh dang phan hoi API loi */
export interface ApiFailure {
  success: false;
  error: string;
  details?: Record<string, string[]>;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

/** Lua chon dung cho o select */
export interface SelectOption {
  value: string | number;
  label: string;
}

/** Tao danh sach lua chon tu map nhan */
export function toOptions<K extends string>(labels: Record<K, string>): SelectOption[] {
  return (Object.keys(labels) as K[]).map((k) => ({ value: k, label: labels[k] }));
}
