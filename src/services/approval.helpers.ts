import 'server-only';
import { AppError, ForbiddenError } from '@/lib/errors';
import { can, type Module } from '@/lib/permissions';
import { getAccessScope, inScope } from '@/lib/scope';
import type { SessionUser } from '@/types';
import type { ApprovalDecisionResult } from '@/types/approval';

/**
 * Kiem tra nguoi dung co duoc phe duyet don cua nhan vien khong.
 * - Phai co quyen approve hoac manage tren module
 * - Khong duoc tu duyet don cua chinh minh (tru admin)
 * - Nhan vien phai nam trong pham vi quan ly
 */
export async function assertCanApprove(user: SessionUser, module: Module, employeeId: number): Promise<void> {
  if (!can(user.role, module, 'approve') && !can(user.role, module, 'manage')) {
    throw new ForbiddenError('Bạn không có quyền phê duyệt');
  }
  if (user.employee_id === employeeId && user.role !== 'admin') {
    throw new ForbiddenError('Không thể tự phê duyệt đơn của chính mình');
  }
  const scope = await getAccessScope(user, module);
  if (!inScope(scope, employeeId)) throw new ForbiddenError('Nhân viên không thuộc phạm vi quản lý của bạn');
}

/** Nguoi dung co the duyet don cua nhan vien nay khong (dung de an/hien nut tren giao dien) */
export function canApproveFor(user: SessionUser, module: Module, employeeId: number, teamIds: number[] | null): boolean {
  if (user.employee_id === employeeId && user.role !== 'admin') return false;
  if (can(user.role, module, 'manage')) return true;
  if (!can(user.role, module, 'approve')) return false;
  return teamIds ? teamIds.includes(employeeId) : false;
}

/** Thong bao ket qua sau khi duyet 1 buoc (dung cho API) */
export function approvalResultMessage(result: ApprovalDecisionResult, noun: string): string {
  if (!result.final) return `Đã duyệt bước. ${noun.charAt(0).toUpperCase()}${noun.slice(1)} chuyển sang bước ${result.current_step}/${result.total_steps}: ${result.next_step_name ?? ''}`;
  return result.status === 'approved' ? `Đã duyệt ${noun}` : `Đã từ chối ${noun}`;
}

/**
 * Xac dinh nhan vien gui don:
 * - Nguoi co quyen manage duoc tao don thay nhan vien khac
 * - Nguoi khac chi tao cho chinh minh
 */
export function resolveRequesterEmployeeId(user: SessionUser, module: Module, requested: number | null | undefined): number {
  if (requested && can(user.role, module, 'manage')) return requested;
  if (!user.employee_id) throw new AppError('Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên', 422);
  return user.employee_id;
}
