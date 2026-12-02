import { translateNavLabel } from '@/i18n';
import type { Locale } from '@/lib/appearance';
import { can, type Action, type Module } from '@/lib/permissions';
import type { IconName } from './icons';
import type { Role } from '@/types';

/**
 * CAU TRUC DIEU HUONG
 * Sidebar hien thi cac "section"; moi section gom 1 hoac nhieu "tab" (cac trang danh sach lien quan).
 * Khi dang o 1 trang tab, thanh tab cua section duoc hien tu dong o dau trang (SectionTabs).
 * Section chi co 1 tab thi khong hien thanh tab.
 */

/** 1 tab = 1 trang danh sach */
export interface NavTab {
  label: string;
  href: string;
  module: Module;
  action?: Action;
}

/** 1 muc tren sidebar */
export interface NavSection {
  label: string;
  /** Icon hien tren sidebar (bat buoc de dung khi thu gon) */
  icon: IconName;
  tabs: NavTab[];
}

export interface NavGroup {
  title: string;
  sections: NavSection[];
}

const single = (label: string, icon: IconName, href: string, module: Module, action?: Action): NavSection => ({
  label,
  icon,
  tabs: [{ label, href, module, action }],
});

/** Cau truc menu chinh cua he thong */
export const NAVIGATION: NavGroup[] = [
  {
    title: 'Tổng quan',
    sections: [
      single('Bảng điều khiển', 'home', '/', 'dashboard'),
      single('Công việc', 'briefcase', '/tasks', 'tasks'),
      {
        label: 'Quy trình',
        icon: 'flow',
        tabs: [
          { label: 'Phiếu quy trình', href: '/processes', module: 'processes' },
          { label: 'Mẫu quy trình', href: '/processes/templates', module: 'processes' },
        ],
      },
      {
        label: 'Hộp duyệt',
        icon: 'inbox',
        tabs: [
          { label: 'Hộp duyệt', href: '/approvals', module: 'approvals' },
          { label: 'Ủy quyền duyệt', href: '/approvals/delegations', module: 'approvals' },
        ],
      },
      single('Thông báo nội bộ', 'megaphone', '/announcements', 'announcements'),
      single('Báo cáo', 'documentChart', '/reports', 'reports'),
    ],
  },
  {
    title: 'Nhân sự',
    sections: [
      {
        label: 'Nhân viên',
        icon: 'users',
        tabs: [
          { label: 'Danh sách nhân viên', href: '/employees', module: 'employees' },
          { label: 'Hợp đồng lao động', href: '/contracts', module: 'contracts' },
          { label: 'Mẫu hợp đồng', href: '/contracts/templates', module: 'contracts', action: 'manage' },
          { label: 'Nghỉ việc', href: '/resignations', module: 'resignations' },
          { label: 'Yêu cầu cập nhật hồ sơ', href: '/profile-requests', module: 'profile_requests' },
        ],
      },
      {
        label: 'Danh bạ',
        icon: 'idCard',
        tabs: [
          { label: 'Danh bạ nhân viên', href: '/directory', module: 'directory' },
          { label: 'Sơ đồ tổ chức', href: '/directory/org-chart', module: 'directory' },
        ],
      },
      {
        label: 'Tiếp nhận & nghỉ việc',
        icon: 'userPlus',
        tabs: [
          { label: 'Checklist công việc', href: '/onboarding', module: 'onboarding' },
          { label: 'Đánh giá thử việc', href: '/onboarding/probation', module: 'onboarding' },
          { label: 'Mẫu checklist', href: '/onboarding/templates', module: 'onboarding', action: 'manage' },
        ],
      },
      {
        label: 'Cơ cấu tổ chức',
        icon: 'building',
        tabs: [
          { label: 'Phòng ban', href: '/departments', module: 'departments' },
          { label: 'Chức vụ', href: '/positions', module: 'positions' },
        ],
      },
    ],
  },
  {
    title: 'Chấm công & nghỉ phép',
    sections: [
      {
        label: 'Chấm công',
        icon: 'clock',
        tabs: [
          { label: 'Chấm công', href: '/attendance', module: 'attendance' },
          { label: 'Bảng công tháng', href: '/attendance/summary', module: 'attendance', action: 'approve' },
          { label: 'Giải trình công', href: '/attendance/adjustments', module: 'attendance' },
          { label: 'Ca làm việc', href: '/attendance/shifts', module: 'shifts' },
          { label: 'Phân ca', href: '/attendance/shift-assignments', module: 'shifts' },
          { label: 'Lịch ca', href: '/attendance/schedule', module: 'shifts' },
          { label: 'Ngày lễ', href: '/holidays', module: 'holidays' },
        ],
      },
      {
        label: 'Nghỉ phép & tăng ca',
        icon: 'calendar',
        tabs: [
          { label: 'Đơn nghỉ phép', href: '/leave', module: 'leave' },
          { label: 'Làm thêm giờ', href: '/overtime', module: 'overtime' },
          { label: 'Công tác', href: '/business-trips', module: 'business_trips' },
          { label: 'Lịch nghỉ', href: '/leave/calendar', module: 'leave' },
          { label: 'Quỹ phép', href: '/leave/balances', module: 'leave' },
          { label: 'Loại nghỉ phép', href: '/leave/types', module: 'leave', action: 'manage' },
          { label: 'Chính sách phép năm', href: '/leave/policy', module: 'leave', action: 'manage' },
        ],
      },
    ],
  },
  {
    title: 'Lương & tài chính',
    sections: [
      {
        label: 'Lương',
        icon: 'banknotes',
        tabs: [
          { label: 'Kỳ lương', href: '/payroll', module: 'payroll', action: 'manage' },
          { label: 'Phiếu lương của tôi', href: '/payroll/my-payslips', module: 'payroll' },
          { label: 'Thang bảng lương', href: '/payroll/salary-grades', module: 'payroll', action: 'manage' },
          { label: 'Công thức lương', href: '/payroll/formulas', module: 'payroll', action: 'manage' },
          { label: 'Thưởng & hoa hồng', href: '/payroll/bonuses', module: 'payroll', action: 'manage' },
          { label: 'Loại phụ cấp', href: '/payroll/allowances', module: 'allowances' },
          { label: 'Phụ cấp nhân viên', href: '/payroll/allowances/employees', module: 'allowances' },
          { label: 'Khen thưởng - Kỷ luật', href: '/rewards', module: 'rewards' },
          { label: 'Quyết toán thuế TNCN', href: '/payroll/tax-finalization', module: 'payroll', action: 'manage' },
          { label: 'Báo cáo BHXH', href: '/payroll/insurance-report', module: 'payroll', action: 'manage' },
        ],
      },
      {
        label: 'Tài chính',
        icon: 'chartPie',
        tabs: [
          { label: 'Tổng quan', href: '/finance', module: 'finance', action: 'manage' },
          { label: 'Đề nghị thanh toán', href: '/finance/expense-claims', module: 'finance' },
          { label: 'Tạm ứng lương', href: '/finance/advances', module: 'finance' },
          { label: 'Ngân sách', href: '/finance/budgets', module: 'finance', action: 'manage' },
          { label: 'Sổ thu chi', href: '/finance/transactions', module: 'finance', action: 'manage' },
          { label: 'Danh mục thu chi', href: '/finance/categories', module: 'finance', action: 'manage' },
        ],
      },
      {
        label: 'Tài sản',
        icon: 'computer',
        tabs: [
          { label: 'Tài sản', href: '/assets', module: 'assets' },
          { label: 'Loại tài sản', href: '/assets/categories', module: 'assets', action: 'manage' },
        ],
      },
    ],
  },
  {
    title: 'Tuyển dụng & phát triển',
    sections: [
      {
        label: 'Tuyển dụng',
        icon: 'briefcase',
        tabs: [
          { label: 'Tin tuyển dụng', href: '/recruitment', module: 'recruitment' },
          { label: 'Ứng viên', href: '/recruitment/candidates', module: 'recruitment' },
          { label: 'Lịch phỏng vấn', href: '/recruitment/interviews', module: 'recruitment' },
        ],
      },
      {
        label: 'Đánh giá hiệu suất',
        icon: 'chartBar',
        tabs: [
          { label: 'Kỳ đánh giá', href: '/performance', module: 'performance' },
          { label: 'Mục tiêu KPI', href: '/performance/goals', module: 'performance' },
        ],
      },
      single('Đào tạo', 'academicCap', '/training', 'training'),
      {
        label: 'Gắn kết & văn hóa',
        icon: 'heart',
        tabs: [
          { label: 'Bảng tin', href: '/social', module: 'social' },
          { label: 'Nhân viên của tháng', href: '/social/employee-of-month', module: 'social' },
          { label: 'Điểm thưởng & quà', href: '/points', module: 'points' },
          { label: 'Ghi nhận', href: '/engagement', module: 'engagement' },
          { label: 'Khảo sát', href: '/engagement/surveys', module: 'engagement' },
          { label: 'Hộp thư góp ý', href: '/engagement/feedback', module: 'engagement' },
        ],
      },
    ],
  },
  {
    title: 'Hệ thống',
    sections: [
      {
        label: 'Quản trị hệ thống',
        icon: 'shield',
        tabs: [
          { label: 'Người dùng', href: '/users', module: 'users' },
          { label: 'Phân quyền', href: '/roles', module: 'roles' },
          { label: 'Luồng phê duyệt', href: '/approvals/workflows', module: 'approvals', action: 'manage' },
          { label: 'Nhập dữ liệu', href: '/imports', module: 'imports' },
          { label: 'Tác vụ tự động', href: '/system/jobs', module: 'system' },
          { label: 'Email hệ thống', href: '/system/emails', module: 'system' },
          { label: 'Giao diện', href: '/system/appearance', module: 'system' },
          { label: 'Nhật ký hệ thống', href: '/audit-logs', module: 'audit' },
          { label: 'Cấu hình', href: '/settings', module: 'settings' },
        ],
      },
    ],
  },
];

/** Loc menu theo vai tro (bo tab khong co quyen, bo section / nhom rong) va dich nhan theo ngon ngu */
export function navigationFor(role: Role, locale: Locale = 'vi'): NavGroup[] {
  const tr = (label: string): string => translateNavLabel(label, locale);
  return NAVIGATION.map((g) => ({
    ...g,
    title: tr(g.title),
    sections: g.sections
      .map((s) => ({
        ...s,
        label: tr(s.label),
        tabs: s.tabs.filter((t) => can(role, t.module, t.action ?? 'view')).map((t) => ({ ...t, label: tr(t.label) })),
      }))
      .filter((s) => s.tabs.length > 0),
  })).filter((g) => g.sections.length > 0);
}

/** Tab khop voi duong dan hien tai (tien to dai nhat), dung cho ca sidebar va thanh tab */
export function findActiveTab(groups: NavGroup[], pathname: string): { section: NavSection; tab: NavTab } | null {
  let best: { section: NavSection; tab: NavTab } | null = null;
  for (const g of groups) {
    for (const section of g.sections) {
      for (const tab of section.tabs) {
        const match = tab.href === '/' ? pathname === '/' : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        if (match && (!best || tab.href.length > best.tab.href.length)) best = { section, tab };
      }
    }
  }
  return best;
}
