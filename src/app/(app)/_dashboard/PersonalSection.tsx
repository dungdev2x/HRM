import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/misc';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import type { PersonalStats } from '@/services/dashboard.service';
import { Kpi, KpiGrid } from './ui';

const QUICK_LINKS: [string, string][] = [
  ['/leave/new', 'Xin nghỉ phép'],
  ['/overtime/new', 'Đăng ký tăng ca'],
  ['/attendance/adjustments/new', 'Giải trình công'],
  ['/finance/expense-claims/new', 'Đề nghị thanh toán'],
  ['/payroll/my-payslips', 'Phiếu lương'],
  ['/profile', 'Hồ sơ của tôi'],
];

/** Khoi "Của tôi": thong ke ca nhan cua nguoi dang nhap */
export function PersonalKpis({ s }: { s: PersonalStats }) {
  return (
    <KpiGrid cols={6}>
      <Kpi label="Công tháng này" value={formatNumber(s.month_work_days)} hint="ngày công" href="/attendance" />
      <Kpi
        label="Đi muộn tháng này"
        value={s.month_late_count}
        hint={s.month_late_count ? `${s.month_late_minutes} phút` : 'Đúng giờ'}
        tone={s.month_late_count >= 3 ? 'warning' : 'default'}
        href="/attendance"
      />
      <Kpi
        label="Phép năm còn lại"
        value={s.annual_leave_remaining !== null ? formatNumber(s.annual_leave_remaining) : '—'}
        hint="ngày"
        href="/leave/balances"
      />
      <Kpi label="Yêu cầu chờ duyệt" value={s.pending_requests} hint="phép, OT, giải trình, chi phí" href="/leave" />
      <Kpi label="Tăng ca tháng này" value={formatNumber(s.overtime_hours_month)} hint="giờ đã duyệt" href="/overtime" />
      <Kpi
        label="Thực lĩnh kỳ gần nhất"
        value={s.last_payslip ? formatCurrency(s.last_payslip.net_salary) : '—'}
        hint={s.last_payslip?.period_name ?? 'Chưa có phiếu lương'}
        href={s.last_payslip ? `/payroll/payslips/${s.last_payslip.id}` : '/payroll/my-payslips'}
      />
    </KpiGrid>
  );
}

/** Cot phu: quy phep, muc tieu, truy cap nhanh, ngay le, thong bao */
export function PersonalSide({ s }: { s: PersonalStats }) {
  return (
    <div className="space-y-6">
      <Card title="Truy cập nhanh">
        <div className="grid grid-cols-2 gap-2 text-sm">
          {QUICK_LINKS.map(([href, label]) => (
            <Link key={href} href={href} className="rounded-md border border-slate-200 px-3 py-2 text-slate-700 hover:border-brand-500 hover:text-brand-700">
              {label}
            </Link>
          ))}
        </div>
        <div className="mt-4 space-y-1 text-xs text-slate-500">
          {s.goal_count > 0 && (
            <div>
              <p className="mb-1">Tiến độ {s.goal_count} mục tiêu KPI kỳ này</p>
              <ProgressBar value={s.goal_progress ?? 0} tone="green" />
            </div>
          )}
          {s.active_trainings > 0 && <p>Đang tham gia {s.active_trainings} khóa đào tạo</p>}
          {s.my_assets > 0 && <p>Đang giữ {s.my_assets} tài sản công ty</p>}
        </div>
      </Card>
      <Card title="Ngày lễ sắp tới">
        {s.upcoming_holidays.length === 0 ? (
          <p className="text-sm text-slate-400">Chưa có lịch nghỉ lễ</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {s.upcoming_holidays.map((h) => (
              <li key={h.holiday_date} className="flex justify-between gap-2">
                <span className="text-slate-700">{h.name}</span>
                <span className="text-slate-500">{formatDate(h.holiday_date)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
