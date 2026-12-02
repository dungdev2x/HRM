import type { ApprovalRequestType } from '@/types/approval';
import type { ConditionOperator } from './types';

/**
 * ============================================================
 * BO DANG KY TRUONG DIEU KIEN THEO LOAI DON
 * ============================================================
 *
 * Nguon duy nhat mo ta "truong nao dung duoc trong dieu kien" cho tung loai don:
 *  - Trinh thiet ke dung de hien danh sach truong, toan tu va o nhap gia tri phu hop.
 *  - Bo may duyet (approval-facts.service.ts) nap gia tri cac truong nay tu CSDL
 *    (ten cot tra ve trung voi `key`), roi dua vao ham xet dieu kien.
 * Them truong moi: khai bao o day + them cot cung ten trong cau SQL nap du lieu.
 */

export const FIELD_TYPES = ['number', 'money', 'enum', 'text', 'boolean'] as const;
export type ConditionFieldType = (typeof FIELD_TYPES)[number];

/** Danh muc dong (nap tu CSDL khi mo trinh thiet ke) */
export const OPTION_SOURCES = ['departments', 'positions', 'roles', 'leave_types', 'expense_categories'] as const;
export type OptionSource = (typeof OPTION_SOURCES)[number];

export interface FieldOption {
  value: string;
  label: string;
}

export interface ConditionFieldDef {
  key: string;
  label: string;
  type: ConditionFieldType;
  /** Don vi hien thi sau gia tri (vd 'ngày', 'giờ', '₫', '%') */
  unit?: string;
  /** Lua chon co dinh (enum tinh) */
  options?: FieldOption[];
  /** Lua chon lay tu danh muc trong CSDL */
  optionsSource?: OptionSource;
  description?: string;
}

/** Toan tu hop le theo kieu truong */
export const OPERATORS_BY_TYPE: Record<ConditionFieldType, ConditionOperator[]> = {
  number: ['gt', 'gte', 'lt', 'lte', 'eq', 'neq', 'in', 'not_in'],
  money: ['gt', 'gte', 'lt', 'lte', 'eq', 'neq'],
  enum: ['eq', 'neq', 'in', 'not_in'],
  text: ['contains', 'eq', 'neq', 'in', 'not_in'],
  boolean: ['eq', 'neq'],
};

/** Toan tu nhan danh sach gia tri */
export const LIST_OPERATORS: ReadonlySet<ConditionOperator> = new Set(['in', 'not_in']);

// ------------------------------------------------------------------
// Truong chung (thong tin nguoi gui don) - co o moi loai don
// ------------------------------------------------------------------

const EMPLOYMENT_TYPE_OPTIONS: FieldOption[] = [
  { value: 'full_time', label: 'Toàn thời gian' },
  { value: 'part_time', label: 'Bán thời gian' },
  { value: 'intern', label: 'Thực tập sinh' },
  { value: 'contractor', label: 'Cộng tác viên' },
];

const EMPLOYEE_STATUS_OPTIONS: FieldOption[] = [
  { value: 'probation', label: 'Thử việc' },
  { value: 'active', label: 'Chính thức' },
  { value: 'on_leave', label: 'Tạm nghỉ' },
];

export const COMMON_FIELDS: ConditionFieldDef[] = [
  { key: 'department_id', label: 'Phòng ban người gửi', type: 'enum', optionsSource: 'departments' },
  { key: 'position_id', label: 'Chức vụ người gửi', type: 'enum', optionsSource: 'positions' },
  { key: 'requester_role', label: 'Vai trò người gửi', type: 'enum', optionsSource: 'roles' },
  { key: 'employment_type', label: 'Loại hợp đồng người gửi', type: 'enum', options: EMPLOYMENT_TYPE_OPTIONS },
  { key: 'employee_status', label: 'Tình trạng người gửi', type: 'enum', options: EMPLOYEE_STATUS_OPTIONS },
  {
    key: 'seniority_months',
    label: 'Thâm niên người gửi',
    type: 'number',
    unit: 'tháng',
    description: 'Số tháng kể từ ngày vào làm tới ngày gửi đơn',
  },
];

// ------------------------------------------------------------------
// Truong rieng theo loai don
// ------------------------------------------------------------------

const OVERTIME_TYPE_OPTIONS: FieldOption[] = [
  { value: 'weekday', label: 'Ngày thường' },
  { value: 'weekend', label: 'Cuối tuần' },
  { value: 'holiday', label: 'Ngày lễ' },
  { value: 'night', label: 'Ban đêm' },
];

const TRANSPORT_OPTIONS: FieldOption[] = [
  { value: 'plane', label: 'Máy bay' },
  { value: 'train', label: 'Tàu hỏa' },
  { value: 'bus', label: 'Xe khách' },
  { value: 'car', label: 'Ô tô' },
  { value: 'company_car', label: 'Xe công ty' },
  { value: 'motorbike', label: 'Xe máy' },
  { value: 'other', label: 'Khác' },
];

export const REQUEST_FIELDS: Record<ApprovalRequestType, ConditionFieldDef[]> = {
  leave: [
    { key: 'days', label: 'Số ngày nghỉ', type: 'number', unit: 'ngày' },
    { key: 'leave_type_id', label: 'Loại phép', type: 'enum', optionsSource: 'leave_types' },
    { key: 'is_paid', label: 'Nghỉ có hưởng lương', type: 'boolean' },
    { key: 'notice_days', label: 'Số ngày báo trước', type: 'number', unit: 'ngày', description: 'Từ ngày gửi đơn tới ngày bắt đầu nghỉ' },
  ],
  overtime: [
    { key: 'hours', label: 'Số giờ làm thêm', type: 'number', unit: 'giờ' },
    { key: 'overtime_type', label: 'Loại làm thêm', type: 'enum', options: OVERTIME_TYPE_OPTIONS },
    { key: 'compensate_with_leave', label: 'Đổi sang nghỉ bù', type: 'boolean' },
  ],
  attendance_adjustment: [
    { key: 'days_ago', label: 'Số ngày từ ngày công cần giải trình', type: 'number', unit: 'ngày' },
  ],
  expense_claim: [
    { key: 'amount', label: 'Số tiền đề nghị', type: 'money', unit: '₫' },
    { key: 'category_id', label: 'Danh mục chi phí', type: 'enum', optionsSource: 'expense_categories' },
    { key: 'title', label: 'Tiêu đề đề nghị', type: 'text' },
  ],
  salary_advance: [
    { key: 'amount', label: 'Số tiền tạm ứng', type: 'money', unit: '₫' },
    { key: 'salary_ratio', label: 'Tỷ lệ so với lương cơ bản', type: 'number', unit: '%' },
  ],
  resignation: [
    { key: 'notice_days', label: 'Số ngày báo trước', type: 'number', unit: 'ngày', description: 'Từ ngày nộp đơn tới ngày làm việc cuối' },
  ],
  business_trip: [
    { key: 'days', label: 'Số ngày công tác', type: 'number', unit: 'ngày' },
    { key: 'estimated_cost', label: 'Chi phí dự kiến', type: 'money', unit: '₫' },
    { key: 'advance_amount', label: 'Số tiền tạm ứng', type: 'money', unit: '₫' },
    { key: 'transport', label: 'Phương tiện', type: 'enum', options: TRANSPORT_OPTIONS },
    { key: 'destination', label: 'Nơi công tác', type: 'text' },
  ],
  profile_change: [],
  probation_review: [],
};

/** Toan bo truong dung duoc cho 1 loai don (rieng truoc, chung sau) */
export function fieldsFor(type: ApprovalRequestType): ConditionFieldDef[] {
  return [...REQUEST_FIELDS[type], ...COMMON_FIELDS];
}

export function findField(type: ApprovalRequestType, key: string): ConditionFieldDef | undefined {
  return fieldsFor(type).find((f) => f.key === key);
}

/** Danh muc dong can nap cho 1 loai don */
export function optionSourcesFor(type: ApprovalRequestType): OptionSource[] {
  return Array.from(new Set(fieldsFor(type).flatMap((f) => (f.optionsSource ? [f.optionsSource] : []))));
}

/** Lua chon da nap theo nguon (truyen tu server xuong trinh thiet ke) */
export type OptionCatalog = Partial<Record<OptionSource, FieldOption[]>>;

export function optionsOf(field: ConditionFieldDef, catalog: OptionCatalog = {}): FieldOption[] {
  return field.options ?? (field.optionsSource ? (catalog[field.optionsSource] ?? []) : []);
}
