import 'server-only';
import { query, type SqlValue } from '@/lib/db';
import { can } from '@/lib/permissions';
import { getAccessScope, scopeCondition } from '@/lib/scope';
import type { SessionUser } from '@/types';

/**
 * TIM KIEM TOAN HE THONG (bang lenh Ctrl+K).
 * Moi nhom ket qua deu kiem tra quyen; toi da 5 ket qua / nhom.
 * So khop dua tren collation utf8mb4_unicode_ci (khong phan biet hoa thuong va dau: "huy" khop "Huy", "nguyen" khop "Nguyễn").
 * Luu y: chu "đ" khong khop "d" trong collation nay.
 */

export type SearchGroupKey = 'employees' | 'departments' | 'positions' | 'contracts' | 'candidates' | 'job_postings' | 'announcements' | 'leave_requests';

export interface SearchItem {
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
}

export interface SearchGroup {
  key: SearchGroupKey;
  label: string;
  items: SearchItem[];
}

export interface QuickAction {
  id: string;
  label: string;
  description: string;
  /** Duong dan; voi kind 'tour' la khoa tour */
  href: string;
  kind: 'link' | 'tour';
  keywords: string;
}

const LIMIT = 5;

function like(q: string): string {
  return `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

function scopeSql(clause: string): string {
  return clause ? `AND ${clause}` : '';
}

export async function globalSearch(user: SessionUser, rawQuery: string): Promise<SearchGroup[]> {
  const q = rawQuery.trim().slice(0, 100);
  if (q.length < 2) return [];
  const term = like(q);
  const numericId = /^\d+$/.test(q) ? Number(q) : null;
  const tasks: Promise<SearchGroup | null>[] = [];

  // Nhan vien: ho so (theo pham vi) hoac danh ba (thong tin cong viec)
  if (can(user.role, 'employees', 'view')) {
    tasks.push(
      (async () => {
        const scope = await getAccessScope(user, 'employees');
        const sc = scopeCondition(scope, 'e.id');
        const rows = await query<{ id: number; full_name: string; employee_code: string; position: string | null; department: string | null }>(
          `SELECT e.id, e.full_name, e.employee_code, p.name AS position, d.name AS department
           FROM employees e LEFT JOIN positions p ON p.id = e.position_id LEFT JOIN departments d ON d.id = e.department_id
           WHERE e.deleted_at IS NULL AND (e.full_name LIKE ? OR e.employee_code LIKE ? OR e.email LIKE ? OR e.phone LIKE ?) ${scopeSql(sc.clause)}
           ORDER BY (e.status IN ('resigned','terminated')), e.full_name LIMIT ${LIMIT}`,
          [term, term, term, term, ...sc.params],
        );
        return {
          key: 'employees',
          label: 'Nhân viên',
          items: rows.map((r) => ({
            id: `emp-${r.id}`,
            title: `${r.full_name} (${r.employee_code})`,
            subtitle: [r.position, r.department].filter(Boolean).join(' · ') || null,
            href: `/employees/${r.id}`,
          })),
        };
      })(),
    );
  } else if (can(user.role, 'directory', 'view')) {
    tasks.push(
      (async () => {
        const rows = await query<{ id: number; full_name: string; position: string | null; department: string | null }>(
          `SELECT e.id, e.full_name, p.name AS position, d.name AS department
           FROM employees e LEFT JOIN positions p ON p.id = e.position_id LEFT JOIN departments d ON d.id = e.department_id
           WHERE e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated') AND e.full_name LIKE ?
           ORDER BY e.full_name LIMIT ${LIMIT}`,
          [term],
        );
        return {
          key: 'employees',
          label: 'Danh bạ',
          items: rows.map((r) => ({
            id: `dir-${r.id}`,
            title: r.full_name,
            subtitle: [r.position, r.department].filter(Boolean).join(' · ') || null,
            href: `/directory?search=${encodeURIComponent(r.full_name)}`,
          })),
        };
      })(),
    );
  }

  if (can(user.role, 'departments', 'view')) {
    tasks.push(
      query<{ id: number; name: string; code: string }>(
        `SELECT id, name, code FROM departments WHERE name LIKE ? OR code LIKE ? ORDER BY is_active DESC, name LIMIT ${LIMIT}`,
        [term, term],
      ).then((rows) => ({
        key: 'departments' as const,
        label: 'Phòng ban',
        items: rows.map((r) => ({ id: `dep-${r.id}`, title: r.name, subtitle: r.code, href: `/departments/${r.id}` })),
      })),
    );
  }

  if (can(user.role, 'positions', 'view')) {
    tasks.push(
      query<{ id: number; name: string; code: string }>(
        `SELECT id, name, code FROM positions WHERE name LIKE ? OR code LIKE ? ORDER BY is_active DESC, name LIMIT ${LIMIT}`,
        [term, term],
      ).then((rows) => ({
        key: 'positions' as const,
        label: 'Chức vụ',
        items: rows.map((r) => ({
          id: `pos-${r.id}`,
          title: r.name,
          subtitle: r.code,
          href: `/positions?search=${encodeURIComponent(r.code)}`,
        })),
      })),
    );
  }

  if (can(user.role, 'contracts', 'view')) {
    tasks.push(
      query<{ id: number; contract_no: string; full_name: string; status: string }>(
        `SELECT c.id, c.contract_no, e.full_name, c.status FROM contracts c JOIN employees e ON e.id = c.employee_id
         WHERE c.contract_no LIKE ? OR e.full_name LIKE ? OR e.employee_code LIKE ? ORDER BY c.start_date DESC LIMIT ${LIMIT}`,
        [term, term, term],
      ).then((rows) => ({
        key: 'contracts' as const,
        label: 'Hợp đồng',
        items: rows.map((r) => ({ id: `ct-${r.id}`, title: r.contract_no, subtitle: r.full_name, href: `/contracts/${r.id}` })),
      })),
    );
  }

  if (can(user.role, 'recruitment', 'view')) {
    tasks.push(
      query<{ id: number; full_name: string; job_title: string; email: string | null }>(
        `SELECT c.id, c.full_name, j.title AS job_title, c.email FROM candidates c JOIN job_postings j ON j.id = c.job_posting_id
         WHERE c.full_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? ORDER BY c.applied_at DESC LIMIT ${LIMIT}`,
        [term, term, term],
      ).then((rows) => ({
        key: 'candidates' as const,
        label: 'Ứng viên',
        items: rows.map((r) => ({ id: `cand-${r.id}`, title: r.full_name, subtitle: r.job_title, href: `/recruitment/candidates/${r.id}` })),
      })),
    );
    tasks.push(
      query<{ id: number; title: string; code: string }>(
        `SELECT id, title, code FROM job_postings WHERE title LIKE ? OR code LIKE ? ORDER BY created_at DESC LIMIT ${LIMIT}`,
        [term, term],
      ).then((rows) => ({
        key: 'job_postings' as const,
        label: 'Tin tuyển dụng',
        items: rows.map((r) => ({ id: `job-${r.id}`, title: r.title, subtitle: r.code, href: `/recruitment/jobs/${r.id}` })),
      })),
    );
  }

  if (can(user.role, 'announcements', 'view')) {
    tasks.push(
      (async () => {
        const params: SqlValue[] = [term, term];
        let visibility = '';
        if (!can(user.role, 'announcements', 'manage')) {
          visibility = `AND a.published_at IS NOT NULL AND a.published_at <= NOW() AND (a.expires_at IS NULL OR a.expires_at > NOW())
            AND (a.department_id IS NULL OR a.department_id = (SELECT department_id FROM employees WHERE id = ?))`;
          params.push(user.employee_id ?? -1);
        }
        const rows = await query<{ id: number; title: string; published_at: string | null }>(
          `SELECT a.id, a.title, a.published_at FROM announcements a
           WHERE (a.title LIKE ? OR a.content LIKE ?) ${visibility}
           ORDER BY COALESCE(a.published_at, a.created_at) DESC LIMIT ${LIMIT}`,
          params,
        );
        return {
          key: 'announcements' as const,
          label: 'Thông báo nội bộ',
          items: rows.map((r) => ({
            id: `ann-${r.id}`,
            title: r.title,
            subtitle: r.published_at ? `Đăng ${r.published_at.slice(8, 10)}/${r.published_at.slice(5, 7)}/${r.published_at.slice(0, 4)}` : 'Bản nháp',
            href: `/announcements/${r.id}`,
          })),
        };
      })(),
    );
  }

  if (can(user.role, 'leave', 'view')) {
    tasks.push(
      (async () => {
        const scope = await getAccessScope(user, 'leave');
        const sc = scopeCondition(scope, 'lr.employee_id');
        const idClause = numericId !== null ? 'lr.id = ? OR ' : '';
        const rows = await query<{ id: number; full_name: string; start_date: string; end_date: string; status: string; type_name: string }>(
          `SELECT lr.id, e.full_name, lr.start_date, lr.end_date, lr.status, lt.name AS type_name
           FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id JOIN leave_types lt ON lt.id = lr.leave_type_id
           WHERE (${idClause}e.full_name LIKE ? OR e.employee_code LIKE ?) ${scopeSql(sc.clause)}
           ORDER BY lr.start_date DESC LIMIT ${LIMIT}`,
          [...(numericId !== null ? [numericId] : []), term, term, ...sc.params],
        );
        const fmt = (d: string): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
        return {
          key: 'leave_requests' as const,
          label: 'Đơn nghỉ phép',
          items: rows.map((r) => ({
            id: `leave-${r.id}`,
            title: `#${r.id} · ${r.full_name}`,
            subtitle: `${r.type_name} · ${fmt(r.start_date)}–${fmt(r.end_date)}`,
            href: `/leave/${r.id}`,
          })),
        };
      })(),
    );
  }

  const groups = await Promise.all(tasks.map((t) => t.catch(() => null)));
  return groups.filter((g): g is SearchGroup => !!g && g.items.length > 0);
}

/** Hanh dong nhanh trong bang lenh, loc theo quyen */
export function quickActionsFor(user: SessionUser): QuickAction[] {
  const self = !!user.employee_id;
  const list: (QuickAction & { allowed: boolean })[] = [
    { id: 'leave-new', label: 'Xin nghỉ phép', description: 'Tạo đơn nghỉ phép mới', href: '/leave/new', kind: 'link', keywords: 'nghi phep don', allowed: self && can(user.role, 'leave') },
    { id: 'ot-new', label: 'Đăng ký tăng ca', description: 'Tạo đơn làm thêm giờ', href: '/overtime/new', kind: 'link', keywords: 'tang ca lam them ot', allowed: self && can(user.role, 'overtime') },
    { id: 'adj-new', label: 'Giải trình công', description: 'Đề nghị sửa giờ chấm công', href: '/attendance/adjustments/new', kind: 'link', keywords: 'giai trinh cham cong quen', allowed: self && can(user.role, 'attendance') },
    { id: 'claim-new', label: 'Tạo đề nghị thanh toán', description: 'Hoàn ứng chi phí kèm chứng từ', href: '/finance/expense-claims/new', kind: 'link', keywords: 'thanh toan chi phi hoan ung', allowed: self && can(user.role, 'finance') },
    { id: 'emp-new', label: 'Thêm nhân viên', description: 'Tạo hồ sơ nhân viên mới', href: '/employees/new', kind: 'link', keywords: 'them nhan vien ho so', allowed: can(user.role, 'employees', 'manage') },
    { id: 'payroll-new', label: 'Tạo kỳ lương', description: 'Mở trang kỳ lương để tạo và tính lương', href: '/payroll', kind: 'link', keywords: 'ky luong tinh luong', allowed: can(user.role, 'payroll', 'manage') },
    { id: 'kudos', label: 'Gửi lời cảm ơn', description: 'Ghi nhận đồng nghiệp', href: '/engagement', kind: 'link', keywords: 'cam on ghi nhan kudos', allowed: can(user.role, 'engagement') },
    { id: 'approvals', label: 'Mở hộp duyệt', description: 'Các đơn đang chờ bạn duyệt', href: '/approvals', kind: 'link', keywords: 'duyet phe duyet', allowed: can(user.role, 'approvals') },
    { id: 'profile', label: 'Hồ sơ & mật khẩu', description: 'Thông tin cá nhân, đổi mật khẩu, bảo mật', href: '/profile', kind: 'link', keywords: 'ho so mat khau bao mat', allowed: true },
    { id: 'tour', label: 'Bắt đầu hướng dẫn', description: 'Xem hướng dẫn sử dụng theo vai trò', href: 'getting-started', kind: 'tour', keywords: 'huong dan tour tro giup', allowed: true },
  ];
  return list.filter((a) => a.allowed).map(({ allowed: _a, ...rest }) => {
    void _a;
    return rest;
  });
}
