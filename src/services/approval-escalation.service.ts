import 'server-only';
import { transaction } from '@/lib/db';
import { notifyEmployee, notifyUser } from '@/lib/notify';
import type { EscalationAction } from '@/lib/approval-graph/types';
import { APPROVAL_REQUEST_TYPE_LABELS, type ApprovalRequestRecord } from '@/types/approval';
import { decideByType, INBOX_DECIDABLE_TYPES } from './approval-dispatch.service';
import {
  addEscalationApprovers,
  approvalLink,
  claimEscalation,
  createSystemApprover,
  currentStepOf,
  listOverdueApprovals,
  logEscalation,
  notifyApprovers,
  pendingApproversOf,
} from './approval-engine.service';

/**
 * ============================================================
 * XU LY BUOC DUYET QUA HAN (SLA)
 * ============================================================
 *
 * Moi buoc duyet co the cau hinh "thoi han (gio)" + "xu ly khi qua han". Khi buoc bat dau, bo may luu
 * approval_requests.sla_due_at = NOW() + thoi han. Tac vu dinh ky goi processApprovalEscalations():
 *
 *   1. Lay cac tien trinh dang cho co sla_due_at <= NOW() va escalated_at IS NULL.
 *   2. "Nhan" viec bang UPDATE ... WHERE escalated_at IS NULL (chi 1 tien trinh thanh cong)
 *      -> chay lai bao nhieu lan cung khong xu ly trung (idempotent).
 *   3. Ap dung hanh dong:
 *        - notify           : nhac nguoi duyet (va nguoi duoc uy quyen), bao nguoi gui.
 *        - escalate_manager : them quan ly truc tiep cua nguoi duyet chua xu ly lam nguoi duyet buoc nay.
 *        - auto_approve     : duyet thay buoc (qua ham nghiep vu cua loai don de chay day du tac dong).
 *   4. Ghi nhat ky 'escalated' vao dong thoi gian duyet.
 * Khi buoc chuyen sang buoc moi, escalated_at duoc xoa va moc SLA tinh lai cho buoc moi.
 */

export interface EscalationReport {
  processed: number;
  notified: number;
  escalated: number;
  auto_approved: number;
  failed: number;
}

async function remindApprovers(ar: ApprovalRequestRecord, stepName: string, hours: number): Promise<void> {
  const pending = await pendingApproversOf(ar);
  await notifyApprovers(pending, ar.request_type, ar.request_id, ar.requester_employee_id, `${stepName} · đã quá hạn ${hours} giờ`);
}

async function escalateOne(ar: ApprovalRequestRecord, report: EscalationReport): Promise<void> {
  const step = currentStepOf(ar);
  const action: EscalationAction = step?.escalation_action ?? 'none';
  if (!step || action === 'none') return;
  if (!(await claimEscalation(ar))) return; // tien trinh khac da xu ly
  const hours = Number(step.sla_hours ?? 0);
  const typeLabel = APPROVAL_REQUEST_TYPE_LABELS[ar.request_type];
  report.processed++;

  if (action === 'auto_approve') {
    if (INBOX_DECIDABLE_TYPES.includes(ar.request_type)) {
      const onBehalfOf = (await pendingApproversOf(ar))[0];
      if (onBehalfOf) {
        try {
          await decideByType(ar.request_type, ar.request_id, createSystemApprover(onBehalfOf), 'approved', null);
          report.auto_approved++;
          return;
        } catch (err) {
          console.error('[APPROVAL ESCALATION] tu dong duyet that bai', ar.id, err);
        }
      }
    }
    // Khong tu dong duyet duoc (loai don duyet tai module khac / loi) -> chi nhac nho
    await logEscalation(ar, `Quá hạn ${hours} giờ: không thể tự động duyệt, đã gửi nhắc nhở người duyệt`);
    await remindApprovers(ar, step.name, hours);
    report.failed++;
    return;
  }

  if (action === 'escalate_manager') {
    const added = await transaction(async (conn) => {
      const users = await addEscalationApprovers(ar, conn);
      await logEscalation(
        ar,
        users.length
          ? `Quá hạn ${hours} giờ: chuyển lên cấp trên ${users.map((u) => u.full_name).join(', ')}`
          : `Quá hạn ${hours} giờ: không tìm thấy cấp trên của người duyệt, đã gửi nhắc nhở`,
        conn,
      );
      return users;
    });
    if (added.length) {
      for (const u of added) {
        await notifyUser(u.id, {
          title: `${typeLabel} quá hạn được chuyển lên bạn`,
          message: `Bước “${step.name}” đã quá ${hours} giờ chưa được xử lý`,
          link: approvalLink(ar.request_type, ar.request_id),
          type: 'approval',
        });
      }
      report.escalated++;
    } else {
      await remindApprovers(ar, step.name, hours);
      report.notified++;
    }
    return;
  }

  // notify
  await logEscalation(ar, `Quá hạn ${hours} giờ: đã gửi nhắc nhở người duyệt`);
  await remindApprovers(ar, step.name, hours);
  await notifyEmployee(ar.requester_employee_id, {
    title: `${typeLabel}: bước duyệt đang chậm`,
    message: `Bước “${step.name}” đã quá ${hours} giờ, hệ thống đã nhắc người duyệt`,
    link: approvalLink(ar.request_type, ar.request_id),
    type: 'info',
  });
  report.notified++;
}

/** Xu ly moi buoc duyet qua han (idempotent; an toan khi chay lap lai hoac chay chong) */
export async function processApprovalEscalations(): Promise<EscalationReport> {
  const report: EscalationReport = { processed: 0, notified: 0, escalated: 0, auto_approved: 0, failed: 0 };
  for (const ar of await listOverdueApprovals()) {
    try {
      await escalateOne(ar, report);
    } catch (err) {
      report.failed++;
      console.error('[APPROVAL ESCALATION]', ar.id, err);
    }
  }
  return report;
}
