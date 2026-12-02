import type { Role } from '@/types';

/**
 * PHAN QUYEN (RBAC)
 * - Quyen duoc luu trong bang role_permissions (quan ly tai trang /roles).
 * - Moi request da dang nhap nap quyen vao bo nho dem (xem permission-cache.ts),
 *   nen `can()` van la ham dong bo va dung duoc o moi noi.
 * - DEFAULT_ACCESS_MATRIX la cau hinh mac dinh: dung khi khoi tao, khi "khoi phuc mac dinh"
 *   va lam du phong khi bo nho dem chua duoc nap.
 * File nay KHONG import ma server de dung chung duoc.
 */

/** Vai tro quan tri he thong: luon co toan quyen, khong the bi khoa quyen */
export const SUPER_ADMIN_ROLE = 'admin';

/** Cac module chuc nang cua he thong */
export const MODULES = [
  'dashboard',
  'employees',
  'departments',
  'positions',
  'contracts',
  'resignations',
  'attendance',
  'shifts',
  'holidays',
  'leave',
  'overtime',
  'payroll',
  'allowances',
  'rewards',
  'finance',
  'assets',
  'recruitment',
  'performance',
  'training',
  'announcements',
  'reports',
  'users',
  'roles',
  'audit',
  'settings',
  // --- bo sung dot 2 ---
  'approvals',
  'business_trips',
  'onboarding',
  'profile_requests',
  'directory',
  'engagement',
  'imports',
  'system',
  // --- bo sung dot 3 ---
  'social',
  'points',
  // --- bo sung dot 4 ---
  'tasks',
  // --- bo sung dot 5 ---
  'processes',
] as const;
export type Module = (typeof MODULES)[number];

/**
 * Hanh dong:
 * - view:     truy cap module, chi thay du lieu cua chinh minh (tu phuc vu)
 * - view_all: xem du lieu cua toan bo nhan vien (khong duoc sua)
 * - approve:  phe duyet / xem du lieu cua nhan vien cap duoi
 * - manage:   quan ly toan bo (them, sua, xoa)
 */
export const ACTIONS = ['view', 'view_all', 'approve', 'manage'] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABELS: Record<Action, string> = {
  view: 'Truy cập',
  view_all: 'Xem toàn bộ',
  approve: 'Duyệt / cấp dưới',
  manage: 'Quản lý',
};

export const ACTION_DESCRIPTIONS: Record<Action, string> = {
  view: 'Vào được chức năng; với dữ liệu cá nhân chỉ thấy của chính mình',
  view_all: 'Xem dữ liệu của toàn bộ nhân viên nhưng không được sửa',
  approve: 'Phê duyệt và xem dữ liệu của nhân viên cấp dưới',
  manage: 'Thêm, sửa, xóa và xem toàn bộ dữ liệu',
};

/** Mo ta 1 module tren man hinh phan quyen */
export interface ModuleDefinition {
  label: string;
  group: string;
  /** Cac hanh dong co y nghia voi module nay */
  actions: readonly Action[];
}

const V: readonly Action[] = ['view', 'manage'];
const VA: readonly Action[] = ['view', 'view_all', 'approve', 'manage'];

export const MODULE_DEFINITIONS: Record<Module, ModuleDefinition> = {
  dashboard: { label: 'Bảng điều khiển', group: 'Tổng quan', actions: ['view'] },
  announcements: { label: 'Thông báo nội bộ', group: 'Tổng quan', actions: V },
  reports: { label: 'Phân tích & báo cáo', group: 'Tổng quan', actions: V },
  employees: { label: 'Hồ sơ nhân viên', group: 'Nhân sự', actions: VA },
  departments: { label: 'Phòng ban', group: 'Nhân sự', actions: V },
  positions: { label: 'Chức vụ', group: 'Nhân sự', actions: V },
  contracts: { label: 'Hợp đồng lao động', group: 'Nhân sự', actions: ['view', 'manage'] },
  resignations: { label: 'Nghỉ việc', group: 'Nhân sự', actions: VA },
  attendance: { label: 'Chấm công', group: 'Chấm công & nghỉ phép', actions: VA },
  shifts: { label: 'Ca làm việc / phân ca', group: 'Chấm công & nghỉ phép', actions: V },
  holidays: { label: 'Ngày lễ', group: 'Chấm công & nghỉ phép', actions: V },
  leave: { label: 'Nghỉ phép', group: 'Chấm công & nghỉ phép', actions: VA },
  overtime: { label: 'Làm thêm giờ', group: 'Chấm công & nghỉ phép', actions: VA },
  payroll: { label: 'Lương', group: 'Lương & tài chính', actions: ['view', 'approve', 'manage'] },
  allowances: { label: 'Phụ cấp', group: 'Lương & tài chính', actions: V },
  rewards: { label: 'Khen thưởng - kỷ luật', group: 'Lương & tài chính', actions: VA },
  finance: { label: 'Tài chính', group: 'Lương & tài chính', actions: VA },
  assets: { label: 'Tài sản', group: 'Lương & tài chính', actions: V },
  recruitment: { label: 'Tuyển dụng', group: 'Phát triển', actions: V },
  performance: { label: 'Đánh giá hiệu suất', group: 'Phát triển', actions: VA },
  training: { label: 'Đào tạo', group: 'Phát triển', actions: V },
  users: { label: 'Người dùng', group: 'Hệ thống', actions: V },
  roles: { label: 'Phân quyền', group: 'Hệ thống', actions: V },
  audit: { label: 'Nhật ký hệ thống', group: 'Hệ thống', actions: ['view'] },
  settings: { label: 'Cấu hình', group: 'Hệ thống', actions: V },
  approvals: { label: 'Hộp duyệt & luồng phê duyệt', group: 'Tổng quan', actions: V },
  business_trips: { label: 'Đơn công tác', group: 'Chấm công & nghỉ phép', actions: VA },
  onboarding: { label: 'Tiếp nhận / nghỉ việc / thử việc', group: 'Nhân sự', actions: VA },
  profile_requests: { label: 'Yêu cầu cập nhật hồ sơ', group: 'Nhân sự', actions: V },
  directory: { label: 'Danh bạ & sơ đồ tổ chức', group: 'Nhân sự', actions: ['view'] },
  engagement: { label: 'Gắn kết nhân viên', group: 'Phát triển', actions: V },
  imports: { label: 'Nhập dữ liệu Excel', group: 'Hệ thống', actions: V },
  system: { label: 'Tác vụ tự động, email, giao diện', group: 'Hệ thống', actions: V },
  social: { label: 'Bảng tin & nhân viên của tháng', group: 'Phát triển', actions: V },
  points: { label: 'Điểm thưởng & đổi quà', group: 'Phát triển', actions: V },
  tasks: { label: 'Công việc', group: 'Tổng quan', actions: ['view', 'view_all', 'manage'] },
  processes: { label: 'Quy trình', group: 'Tổng quan', actions: V },
};

/** Khoa quyen dang 'module:action' */
export type PermissionKey = `${Module}:${Action}`;

export function permissionKey(module: Module, action: Action): PermissionKey {
  return `${module}:${action}`;
}

export function isValidPermission(module: string, action: string): boolean {
  return (
    (MODULES as readonly string[]).includes(module) &&
    MODULE_DEFINITIONS[module as Module].actions.includes(action as Action)
  );
}

// ------------------------------------------------------------------
// Cau hinh mac dinh cho 5 vai tro he thong
// ------------------------------------------------------------------

type AccessRule = Record<Action, readonly Role[]>;

const ALL: readonly Role[] = ['admin', 'hr', 'accountant', 'manager', 'employee'];
const HR: readonly Role[] = ['admin', 'hr'];
const HR_MANAGER: readonly Role[] = ['admin', 'hr', 'manager'];
const FINANCE: readonly Role[] = ['admin', 'accountant'];
const HR_FINANCE: readonly Role[] = ['admin', 'hr', 'accountant'];
const NONE: readonly Role[] = [];

/**
 * Ma tran phan quyen mac dinh.
 * - Nhan vien (employee) "view" nghia la tu phuc vu: chi thay du lieu cua chinh minh.
 * - Quan ly (manager) "approve" ap dung cho nhan vien thuoc quyen.
 */
export const DEFAULT_ACCESS_MATRIX: Record<Module, AccessRule> = {
  dashboard: { view: ALL, view_all: NONE, manage: NONE, approve: NONE },
  employees: { view: HR_FINANCE.concat('manager'), view_all: ['accountant'], manage: HR, approve: ['manager'] },
  departments: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  positions: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  contracts: { view: HR_FINANCE, view_all: NONE, manage: HR, approve: NONE },
  resignations: { view: ALL, view_all: NONE, manage: HR, approve: HR_MANAGER },
  attendance: { view: ALL, view_all: NONE, manage: HR, approve: HR_MANAGER },
  shifts: { view: HR_MANAGER, view_all: NONE, manage: HR, approve: NONE },
  holidays: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  leave: { view: ALL, view_all: NONE, manage: HR, approve: HR_MANAGER },
  overtime: { view: ALL, view_all: NONE, manage: HR, approve: HR_MANAGER },
  payroll: { view: ALL, view_all: NONE, manage: HR_FINANCE, approve: FINANCE },
  allowances: { view: HR_FINANCE, view_all: NONE, manage: HR_FINANCE, approve: NONE },
  rewards: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  finance: { view: ALL, view_all: NONE, manage: FINANCE, approve: ['admin', 'accountant', 'manager'] },
  assets: { view: ALL, view_all: NONE, manage: ['admin', 'hr', 'accountant'], approve: NONE },
  recruitment: { view: HR_MANAGER, view_all: NONE, manage: HR, approve: NONE },
  performance: { view: ALL, view_all: NONE, manage: HR, approve: HR_MANAGER },
  training: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  announcements: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  reports: { view: ['admin', 'hr', 'accountant', 'manager'], view_all: NONE, manage: HR_FINANCE, approve: NONE },
  users: { view: ['admin'], view_all: NONE, manage: ['admin'], approve: NONE },
  roles: { view: ['admin'], view_all: NONE, manage: ['admin'], approve: NONE },
  audit: { view: ['admin'], view_all: NONE, manage: NONE, approve: NONE },
  settings: { view: ['admin', 'hr', 'accountant'], view_all: NONE, manage: ['admin'], approve: NONE },
  approvals: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  business_trips: { view: ALL, view_all: NONE, manage: HR, approve: HR_MANAGER },
  onboarding: { view: ALL, view_all: NONE, manage: HR, approve: HR_MANAGER },
  profile_requests: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  directory: { view: ALL, view_all: NONE, manage: NONE, approve: NONE },
  engagement: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  imports: { view: HR_FINANCE, view_all: NONE, manage: HR_FINANCE, approve: NONE },
  system: { view: ['admin'], view_all: NONE, manage: ['admin'], approve: NONE },
  social: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  points: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
  // Moi nguoi xem / tao viec cua minh; truong phong tu dong thay viec cua phong (xem task.service); admin quan ly tat ca
  tasks: { view: ALL, view_all: NONE, manage: ['admin'], approve: NONE },
  // Moi nguoi khoi tao phieu quy trinh va xu ly buoc cua minh; Nhan su cau hinh mau quy trinh va xem toan bo phieu
  processes: { view: ALL, view_all: NONE, manage: HR, approve: NONE },
};

/** Cac module bo sung o dot 2 (migration 027 cap quyen mac dinh cho vai tro he thong) */
export const PHASE2_MODULES: readonly Module[] = [
  'approvals',
  'business_trips',
  'onboarding',
  'profile_requests',
  'directory',
  'engagement',
  'imports',
  'system',
];

/** Cac module bo sung o dot 3 (migration 041 cap quyen mac dinh cho vai tro he thong) */
export const PHASE3_MODULES: readonly Module[] = ['social', 'points'];

/** Cac module bo sung o dot 4 (migration 048 cap quyen mac dinh cho vai tro he thong) */
export const PHASE4_MODULES: readonly Module[] = ['tasks'];

/** Cac module bo sung o dot 5 (migration 054 cap quyen mac dinh cho vai tro he thong) */
export const PHASE5_MODULES: readonly Module[] = ['processes'];

/** Danh sach quyen mac dinh cua 1 vai tro he thong */
export function defaultPermissionsFor(role: Role): PermissionKey[] {
  const keys: PermissionKey[] = [];
  for (const m of MODULES) {
    for (const a of MODULE_DEFINITIONS[m].actions) {
      if (DEFAULT_ACCESS_MATRIX[m][a].includes(role)) keys.push(permissionKey(m, a));
    }
  }
  return keys;
}

// ------------------------------------------------------------------
// Bo nho dem quyen (nap tu DB boi permission-cache.ts)
// ------------------------------------------------------------------

declare global {
  // eslint-disable-next-line no-var
  var __hrmPermissionMap: Map<string, Set<string>> | undefined;
}

/** Thay the toan bo bang quyen trong bo nho (role -> tap 'module:action') */
export function setPermissionMap(map: Map<string, Set<string>>): void {
  globalThis.__hrmPermissionMap = map;
}

export function can(role: Role, module: Module, action: Action = 'view'): boolean {
  if (role === SUPER_ADMIN_ROLE) return true;
  const map = globalThis.__hrmPermissionMap;
  if (map) return map.get(role)?.has(permissionKey(module, action)) ?? false;
  return DEFAULT_ACCESS_MATRIX[module][action].includes(role);
}

/** Nguoi dung chi duoc xem du lieu cua chinh minh (khong co quyen quan ly/duyet/xem toan bo) */
export function isSelfServiceOnly(role: Role, module: Module): boolean {
  return (
    can(role, module, 'view') &&
    !can(role, module, 'manage') &&
    !can(role, module, 'approve') &&
    !can(role, module, 'view_all')
  );
}
