import 'server-only';
import { syncAutomaticPoints } from '@/services/points.service';
import { dispatchPendingPushes } from '@/services/push.service';
import { ensureUpcomingProbationReviews } from '@/services/probation.service';
import { generateCelebrationPosts } from '@/services/social.service';
import { processApprovalEscalations } from '@/services/approval-escalation.service';
import { registerEmployeeChangeJobs } from './employee-changes';
import { registerLeaveAccrualJobs } from './leave-accrual';
import { registerJob } from './registry';

/**
 * Tac vu dinh ky cua cac module nghiep vu (dang ky tu registerBuiltinJobs).
 * Them tac vu moi cua module vao day.
 */
export function registerIntegrationJobs(): void {
  registerJob({
    key: 'onboarding.probation_reviews',
    name: 'Tạo phiếu đánh giá thử việc',
    description: 'Tự tạo phiếu đánh giá cho nhân viên sắp hết thử việc (theo số ngày cấu hình) và gửi cho quản lý trực tiếp.',
    schedule: 'daily_0700',
    run: async () => {
      const created = await ensureUpcomingProbationReviews();
      return { processed: created, message: `Đã tạo ${created} phiếu đánh giá thử việc` };
    },
  });

  registerJob({
    key: 'social.celebrations',
    name: 'Bài chúc mừng tự động',
    description: 'Đăng bài chúc mừng sinh nhật, kỷ niệm ngày vào làm và chào mừng nhân viên mới lên bảng tin.',
    schedule: 'daily_0700',
    run: async () => {
      const created = await generateCelebrationPosts();
      return { processed: created, message: `Đã đăng ${created} bài chúc mừng` };
    },
  });

  registerJob({
    key: 'points.sync',
    name: 'Cộng điểm thưởng tự động',
    description: 'Cộng điểm đi làm đúng giờ, chuỗi ngày đúng giờ, được ghi nhận và hoàn thành đào tạo (không cộng trùng).',
    schedule: 'daily_0100',
    run: async () => {
      const r = await syncAutomaticPoints();
      return { processed: r.inserted, message: `Đã cộng ${r.inserted} lượt điểm (${r.from} → ${r.to})` };
    },
  });

  registerJob({
    key: 'push.dispatch',
    name: 'Gửi thông báo đẩy',
    description: 'Gửi thông báo mới tới các thiết bị đã bật thông báo đẩy (PWA). Khi có người đang mở ứng dụng, thông báo còn được gửi ngay trong vài giây.',
    schedule: 'every_5_minutes',
    run: async () => {
      const r = await dispatchPendingPushes();
      return { processed: r.sent, message: `${r.notifications} thông báo · gửi ${r.sent} · lỗi ${r.failed} · xóa ${r.removed} thiết bị hết hạn` };
    },
  });

  registerJob({
    key: 'approvals.escalate',
    name: 'Xử lý bước duyệt quá hạn',
    description: 'Nhắc người duyệt, chuyển lên cấp trên hoặc tự động duyệt các bước quá thời hạn xử lý theo cấu hình luồng duyệt.',
    schedule: 'every_5_minutes',
    run: async () => {
      const r = await processApprovalEscalations();
      return { processed: r.processed, message: `Nhắc ${r.notified} · chuyển cấp trên ${r.escalated} · tự duyệt ${r.auto_approved} · lỗi ${r.failed}` };
    },
  });

  // Quyet dinh nhan su co ngay hieu luc; cong don phep nam va huy phep chuyen het han
  registerEmployeeChangeJobs();
  registerLeaveAccrualJobs();
}
