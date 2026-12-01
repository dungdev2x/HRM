import 'server-only';
import { execute, query } from '@/lib/db';
import { formatDate, todayString } from '@/lib/format';
import { sendPendingEmails } from '@/lib/mailer';
import { notifyEmployee, notifyManagerOf, notifyUsersWithPermission } from '@/lib/notify';
import { formatISODate, parseDate } from '@/lib/workdays';
import { refreshExpiredContracts } from '@/services/contract.service';
import { initializeYearBalances } from '@/services/leave-balance.service';
import { purgeExpiredSecurityData } from '@/services/security.service';
import { getNumberSetting } from '@/services/settings.service';
import { registerIntegrationJobs } from './integrations';
import { listJobs, registerJob } from './registry';

function addDays(date: string, days: number): string {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return formatISODate(d);
}

/** Moc ngay nhac (loai trung, chi so duong) */
function reminderDays(main: number, extra: number): number[] {
  return Array.from(new Set([main, extra].filter((d) => d > 0)));
}

let registered = false;

/** Dang ky cac tac vu co san. Module khac: goi registerJob() trong file cua minh va import file do o day. */
export function registerBuiltinJobs(): void {
  if (registered && listJobs().length > 0) return;
  registered = true;

  registerJob({
    key: 'email.send_pending',
    name: 'Gửi email trong hàng đợi',
    description: 'Gửi các email thông báo, đặt lại mật khẩu, phiếu lương… đang chờ (tối đa 100 email mỗi lần).',
    schedule: 'every_5_minutes',
    run: async () => {
      const r = await sendPendingEmails(100);
      return { processed: r.sent + r.failed + r.skipped, message: `Đã gửi ${r.sent}, lỗi ${r.failed}, bỏ qua ${r.skipped} (chưa cấu hình SMTP)` };
    },
  });

  registerJob({
    key: 'contracts.expire',
    name: 'Chuyển hợp đồng hết hạn',
    description: 'Đánh dấu "Hết hạn" cho hợp đồng đang hiệu lực đã qua ngày kết thúc.',
    schedule: 'daily_0100',
    run: async () => {
      const n = await refreshExpiredContracts();
      return { processed: n, message: `Đã chuyển ${n} hợp đồng sang hết hạn` };
    },
  });

  registerJob({
    key: 'contracts.expiry_reminder',
    name: 'Nhắc hợp đồng sắp hết hạn',
    description: 'Thông báo (kèm email) cho Nhân sự và nhân viên khi hợp đồng còn N ngày (cấu hình) và còn 7 ngày.',
    schedule: 'daily_0700',
    run: async () => {
      const today = todayString();
      const days = reminderDays(await getNumberSetting('jobs.contract_expiry_notice_days', 30), 7);
      let count = 0;
      for (const d of days) {
        const rows = await query<{ id: number; contract_no: string; employee_id: number; full_name: string; end_date: string }>(
          `SELECT c.id, c.contract_no, c.employee_id, e.full_name, c.end_date FROM contracts c
           JOIN employees e ON e.id = c.employee_id
           WHERE c.status = 'active' AND c.end_date = ? AND e.deleted_at IS NULL`,
          [addDays(today, d)],
        );
        for (const r of rows) {
          const message = `Hợp đồng ${r.contract_no} của ${r.full_name} hết hạn ngày ${formatDate(r.end_date)} (còn ${d} ngày).`;
          await notifyUsersWithPermission('contracts', 'manage', {
            title: `Hợp đồng sắp hết hạn: ${r.full_name}`,
            message,
            link: `/contracts/${r.id}`,
            type: 'warning',
          });
          await notifyEmployee(r.employee_id, {
            title: 'Hợp đồng lao động của bạn sắp hết hạn',
            message: `Hợp đồng ${r.contract_no} hết hạn ngày ${formatDate(r.end_date)}. Phòng Nhân sự sẽ liên hệ để gia hạn.`,
            type: 'warning',
          });
          count++;
        }
      }
      return { processed: count, message: `Đã nhắc ${count} hợp đồng` };
    },
  });

  registerJob({
    key: 'employees.probation_reminder',
    name: 'Nhắc thử việc sắp kết thúc',
    description: 'Thông báo cho Nhân sự và quản lý trực tiếp khi nhân viên còn N ngày (cấu hình) và 3 ngày hết thử việc.',
    schedule: 'daily_0700',
    run: async () => {
      const today = todayString();
      const days = reminderDays(await getNumberSetting('jobs.probation_notice_days', 15), 3);
      let count = 0;
      for (const d of days) {
        const rows = await query<{ id: number; full_name: string; probation_end_date: string }>(
          `SELECT id, full_name, probation_end_date FROM employees
           WHERE deleted_at IS NULL AND status = 'probation' AND probation_end_date = ?`,
          [addDays(today, d)],
        );
        for (const r of rows) {
          const input = {
            title: `Sắp hết thử việc: ${r.full_name}`,
            message: `${r.full_name} kết thúc thử việc ngày ${formatDate(r.probation_end_date)} (còn ${d} ngày). Vui lòng đánh giá thử việc.`,
            link: `/employees/${r.id}`,
            type: 'warning' as const,
          };
          await notifyUsersWithPermission('employees', 'manage', input);
          await notifyManagerOf(r.id, input);
          count++;
        }
      }
      return { processed: count, message: `Đã nhắc ${count} nhân viên thử việc` };
    },
  });

  registerJob({
    key: 'employees.birthday',
    name: 'Thông báo sinh nhật',
    description: 'Báo cho quản lý trực tiếp và trưởng phòng về nhân viên có sinh nhật hôm nay.',
    schedule: 'daily_0700',
    run: async () => {
      const today = todayString();
      const rows = await query<{ id: number; full_name: string; manager_id: number | null; dept_manager_id: number | null }>(
        `SELECT e.id, e.full_name, e.manager_id, d.manager_id AS dept_manager_id
         FROM employees e LEFT JOIN departments d ON d.id = e.department_id
         WHERE e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')
           AND e.date_of_birth IS NOT NULL AND DATE_FORMAT(e.date_of_birth, '%m-%d') = ?`,
        [today.slice(5)],
      );
      for (const r of rows) {
        const targets = new Set([r.manager_id, r.dept_manager_id].filter((x): x is number => !!x && x !== r.id));
        for (const t of targets) {
          await notifyEmployee(t, { title: `Hôm nay là sinh nhật của ${r.full_name} 🎂`, message: 'Đừng quên gửi lời chúc mừng!', type: 'info' });
        }
        await notifyEmployee(r.id, { title: 'Chúc mừng sinh nhật! 🎉', message: 'Chúc bạn một ngày sinh nhật thật vui vẻ và hạnh phúc.', type: 'success' });
      }
      return { processed: rows.length, message: `${rows.length} nhân viên có sinh nhật hôm nay` };
    },
  });

  registerJob({
    key: 'leave.new_year',
    name: 'Khởi tạo quỹ phép năm mới',
    description: 'Ngày 1/1: tính phép năm mới (theo thâm niên) và chuyển phép tồn năm trước theo cấu hình loại nghỉ.',
    schedule: 'yearly_jan_1',
    run: async () => {
      const year = Number(todayString().slice(0, 4));
      const r = await initializeYearBalances(year);
      return { processed: r.balances, message: `Năm ${year}: ${r.employees} nhân viên, ${r.balances} quỹ phép` };
    },
  });

  registerJob({
    key: 'maintenance.cleanup',
    name: 'Dọn dẹp dữ liệu cũ',
    description: 'Xóa thông báo đã đọc, email đã gửi và lịch sử tác vụ cũ hơn N ngày (cấu hình); xóa mã đặt lại mật khẩu hết hạn.',
    schedule: 'monthly_first_day',
    run: async () => {
      const days = await getNumberSetting('jobs.cleanup_days', 180);
      const a = await execute('DELETE FROM notifications WHERE is_read = 1 AND created_at < DATE_SUB(NOW(), INTERVAL ? DAY)', [days]);
      const b = await execute("DELETE FROM email_outbox WHERE status IN ('sent','skipped') AND created_at < DATE_SUB(NOW(), INTERVAL ? DAY)", [days]);
      const c = await execute('DELETE FROM scheduled_job_runs WHERE started_at < DATE_SUB(NOW(), INTERVAL ? DAY)', [days]);
      const d = await purgeExpiredSecurityData();
      const total = a.affectedRows + b.affectedRows + c.affectedRows + d;
      return { processed: total, message: `Đã xóa ${a.affectedRows} thông báo, ${b.affectedRows} email, ${c.affectedRows} lịch sử tác vụ, ${d} bản ghi bảo mật` };
    },
  });

  // Tac vu cua cac module nghiep vu khac
  registerIntegrationJobs();
}
