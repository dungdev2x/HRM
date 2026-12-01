import 'server-only';
import { AppError } from '@/lib/errors';
import type { SessionUser } from '@/types';
import { APPROVAL_REQUEST_TYPE_LABELS, type ApprovalDecisionResult, type ApprovalRequestType } from '@/types/approval';
import { decideAdjustment } from './attendance-adjustment.service';
import { decideBusinessTrip } from './business-trip.service';
import { decideExpenseClaim } from './expense-claim.service';
import { decideLeaveRequest } from './leave-request.service';
import { decideOvertimeRequest } from './overtime.service';
import { decideResignation } from './resignation.service';
import { decideSalaryAdvance } from './salary-advance.service';

/**
 * Chuyen quyet dinh tu Hop duyet toi dung ham nghiep vu cua tung loai don
 * (ham nghiep vu goi bo may duyet va chay tac dong khi duyet xong).
 * Loai don cua module khac (profile_change, probation_review) duyet tai trang chi tiet cua module do.
 */
export async function decideByType(
  type: ApprovalRequestType,
  id: number,
  user: SessionUser,
  decision: 'approved' | 'rejected',
  rejectReason: string | null,
): Promise<ApprovalDecisionResult> {
  const input = { decision, reject_reason: rejectReason };
  switch (type) {
    case 'leave':
      return decideLeaveRequest(id, user, input);
    case 'overtime':
      return decideOvertimeRequest(id, user, input);
    case 'attendance_adjustment':
      return decideAdjustment(id, user, input);
    case 'expense_claim':
      return decideExpenseClaim(id, input, user);
    case 'salary_advance':
      return decideSalaryAdvance(id, input, user);
    case 'resignation':
      return decideResignation(id, { ...input, approved_last_day: null }, user);
    case 'business_trip':
      return decideBusinessTrip(id, user, input);
    default:
      throw new AppError(`${APPROVAL_REQUEST_TYPE_LABELS[type]}: vui lòng duyệt tại trang chi tiết của đơn`, 422);
  }
}

/** Loai don duyet duoc ngay trong Hop duyet (duyet hang loat) */
export const INBOX_DECIDABLE_TYPES: ApprovalRequestType[] = [
  'leave',
  'overtime',
  'attendance_adjustment',
  'expense_claim',
  'salary_advance',
  'resignation',
  'business_trip',
];
