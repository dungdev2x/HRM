import 'server-only';
import { applyDueEmployeeChanges } from '@/services/employee-change.service';
import { registerJob } from './registry';

/**
 * Tac vu hang ngay: ap dung cac quyet dinh nhan su den ngay hieu luc.
 * Ham applyDueEmployeeChanges idempotent nen chay lai (hoac chay bu) khong ap dung trung.
 */
export function registerEmployeeChangeJobs(): void {
  registerJob({
    key: 'employees.apply_scheduled_changes',
    name: 'Áp dụng quyết định nhân sự đến hạn',
    description:
      'Cập nhật hồ sơ nhân viên theo các quyết định (thăng chức, điều chuyển, điều chỉnh lương…) đến ngày hiệu lực; ghi nhật ký và thông báo cho nhân viên, bộ phận Nhân sự.',
    schedule: 'daily_0100',
    run: async () => {
      const r = await applyDueEmployeeChanges();
      return {
        processed: r.applied,
        message: `Đến hạn ${r.due} · đã áp dụng ${r.applied}${r.failed ? ` · lỗi ${r.failed}` : ''}`,
      };
    },
  });
}
