import 'server-only';
import { formatDays } from '@/lib/leave-policy/engine';
import { processCarryOverExpiry, runMonthlyAccrual } from '@/services/leave-policy.service';
import { registerJob } from './registry';

/**
 * Tac vu dinh ky cua chinh sach phep nam (idempotent, chay lai khong cong trung).
 * Ket chuyen cuoi nam da nam trong tac vu 'leave.new_year' (initializeYearBalances goi rolloverYear).
 *
 * Dang ky: goi registerLeaveAccrualJobs() trong registerIntegrationJobs() (src/jobs/integrations.ts).
 */
export function registerLeaveAccrualJobs(): void {
  registerJob({
    key: 'leave.monthly_accrual',
    name: 'Tính phép năm theo chính sách',
    description: 'Ngày 1 hằng tháng: tính lại quỹ phép năm hiện tại theo chính sách (cộng dồn tháng, thâm niên, nhân viên mới/nghỉ việc) và đánh dấu số dư âm.',
    schedule: 'monthly_first_day',
    run: async () => {
      const r = await runMonthlyAccrual();
      return {
        processed: r.employees,
        message: `Tính đến ${r.asOf}: ${r.types} loại phép, ${r.employees} nhân viên${r.flagged ? `, ${r.flagged} quỹ phép âm cần xem xét` : ''}`,
      };
    },
  });

  registerJob({
    key: 'leave.carry_over_expiry',
    name: 'Hủy phép tồn hết hạn',
    description: 'Hằng ngày: hủy phần phép năm trước chuyển sang chưa sử dụng khi đã qua hạn (mặc định 31/03), không thay đổi số ngày đã nghỉ.',
    schedule: 'daily_0100',
    run: async () => {
      const r = await processCarryOverExpiry();
      return { processed: r.balances, message: `Đã xử lý ${r.balances} quỹ phép, hủy ${formatDays(r.expiredDays)} ngày phép tồn hết hạn` };
    },
  });
}
