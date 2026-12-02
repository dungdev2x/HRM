import Link from 'next/link';
import { Icon, type IconName } from '@/components/layout/icons';
import { Card } from '@/components/ui/Card';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import type { AnnouncementBrief } from '@/services/dashboard.service';
import type { PersonalStats } from '@/services/dashboard.service';
import { Kpi, KpiGrid } from './ui';

/** Loi tat: duong dan, nhan, bieu tuong, mau nen bieu tuong (co dinh, khong doi theo che do toi) */
const QUICK_LINKS: { href: string; label: string; icon: IconName; color: string }[] = [
  { href: '/leave/new', label: 'Xin nghỉ phép', icon: 'calendar', color: '#6366f1' },
  { href: '/overtime/new', label: 'Đăng ký làm thêm giờ', icon: 'clock', color: '#f59e0b' },
  { href: '/attendance/adjustments/new', label: 'Giải trình công', icon: 'documentChart', color: '#0ea5e9' },
  { href: '/finance/expense-claims/new', label: 'Đề nghị thanh toán', icon: 'banknotes', color: '#10b981' },
  { href: '/payroll/my-payslips', label: 'Phiếu lương', icon: 'idCard', color: '#ec4899' },
  { href: '/profile', label: 'Hồ sơ của tôi', icon: 'userCircle', color: '#8b5cf6' },
];

/** Khoi "Của tôi": thong ke ca nhan cua nguoi dang nhap */
export function PersonalKpis({ s }: { s: PersonalStats }) {
  return (
    <KpiGrid cols={6}>
      <Kpi icon="clock" label="Công tháng này" value={formatNumber(s.month_work_days)} hint="ngày công" href="/attendance" />
      <Kpi
        icon="bell"
        label="Đi muộn tháng này"
        value={s.month_late_count}
        hint={s.month_late_count ? `Tổng ${s.month_late_minutes} phút` : 'Luôn đúng giờ'}
        tone={s.month_late_count >= 3 ? 'warning' : s.month_late_count === 0 ? 'good' : 'default'}
        href="/attendance"
      />
      <Kpi
        icon="calendar"
        label="Phép năm còn lại"
        value={s.annual_leave_remaining !== null ? formatNumber(s.annual_leave_remaining) : '—'}
        hint="ngày"
        href="/leave/balances"
      />
      <Kpi
        icon="inbox"
        label="Đơn của tôi chờ duyệt"
        value={s.pending_requests}
        hint="phép, làm thêm, công tác, tạm ứng, thanh toán"
        tone={s.pending_requests ? 'warning' : 'default'}
        href="/leave"
      />
      <Kpi icon="chartBar" label="Làm thêm giờ tháng này" value={formatNumber(s.overtime_hours_month)} hint="giờ đã duyệt" href="/overtime" />
      <Kpi
        icon="banknotes"
        label="Thực lĩnh kỳ gần nhất"
        value={s.last_payslip ? formatCurrency(s.last_payslip.net_salary) : '—'}
        hint={s.last_payslip?.period_name ?? 'Chưa có phiếu lương'}
        href={s.last_payslip ? `/payroll/payslips/${s.last_payslip.id}` : '/payroll/my-payslips'}
      />
    </KpiGrid>
  );
}

/** Quy phep nam nay: thanh tien do da dung / duoc huong */
export function LeaveBalanceCard({ s }: { s: PersonalStats }) {
  return (
    <Card
      title="Quỹ phép năm nay"
      actions={
        <Link href="/leave/new" className="text-xs font-medium text-brand-700 hover:underline">
          Xin nghỉ
        </Link>
      }
      className="h-full"
    >
      {s.leave_balances.length === 0 ? (
        <p className="text-sm text-slate-400">Chưa được cấp quỹ phép năm nay</p>
      ) : (
        <>
          {(() => {
            const entitled = s.leave_balances.reduce((t, b) => t + (Number(b.entitled) || 0), 0);
            const remaining = s.leave_balances.reduce((t, b) => t + (Number(b.remaining) || 0), 0);
            const used = Math.max(0, entitled - remaining);
            return (
              <div className="mb-5 grid grid-cols-3 divide-x divide-slate-100 rounded-lg bg-slate-50 py-3 text-center">
                {[
                  ['Được hưởng', entitled, 'text-slate-900'],
                  ['Đã dùng', used, 'text-amber-600'],
                  ['Còn lại', remaining, 'text-brand-700'],
                ].map(([label, value, tone]) => (
                  <div key={String(label)}>
                    <p className={`text-xl font-semibold tabular-nums ${tone}`}>{formatNumber(Number(value))}</p>
                    <p className="text-xs text-slate-500">{label}</p>
                  </div>
                ))}
              </div>
            );
          })()}
          <ul className="space-y-4">
            {s.leave_balances.slice(0, 4).map((b) => {
              const entitled = Number(b.entitled) || 0;
              const remaining = Number(b.remaining) || 0;
              const usedPct = entitled > 0 ? Math.min(100, Math.max(0, ((entitled - remaining) / entitled) * 100)) : 0;
              return (
                <li key={b.leave_type_name}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-slate-700">{b.leave_type_name}</span>
                    <span className="shrink-0 text-slate-500 tabular-nums">
                      <strong className="text-slate-900">{formatNumber(remaining)}</strong> / {formatNumber(entitled)} ngày
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" title={`Đã dùng ${Math.round(usedPct)}%`}>
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${100 - usedPct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <Link href="/leave/balances/explain" className="mt-4 inline-block text-xs font-medium text-brand-700 hover:underline">
            Xem cách tính quỹ phép →
          </Link>
        </>
      )}
    </Card>
  );
}

/** Phat trien ca nhan: muc tieu KPI, dao tao, tai san dang giu */
export function GrowthCard({ s }: { s: PersonalStats }) {
  const goal = Math.round(s.goal_progress ?? 0);
  const rows: { icon: IconName; label: string; value: string; href: string }[] = [
    { icon: 'academicCap', label: 'Khóa đào tạo đang học', value: String(s.active_trainings), href: '/training' },
    { icon: 'computer', label: 'Tài sản đang giữ', value: String(s.my_assets), href: '/assets' },
  ];
  return (
    <Card title="Mục tiêu & phát triển" className="h-full">
      <div className="flex items-center gap-4">
        {/* Vong tien do muc tieu */}
        <div
          className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(var(--color-brand-500) ${goal * 3.6}deg, var(--color-slate-100) 0deg)` }}
          role="img"
          aria-label={`Tiến độ mục tiêu ${goal}%`}
        >
          <span className="grid h-[60px] w-[60px] place-items-center rounded-full bg-white text-base font-semibold text-slate-900 tabular-nums">{goal}%</span>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-800">Tiến độ mục tiêu KPI</p>
          <p className="mt-0.5 text-xs text-slate-500">{s.goal_count > 0 ? `${s.goal_count} mục tiêu trong kỳ đánh giá` : 'Chưa có mục tiêu trong kỳ này'}</p>
          <Link href="/performance" className="mt-1 inline-block text-xs font-medium text-brand-700 hover:underline">
            Xem đánh giá →
          </Link>
        </div>
      </div>
      <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
        {rows.map((r) => (
          <li key={r.label}>
            <Link href={r.href} className="flex items-center gap-3 py-2.5 text-sm hover:text-brand-700">
              <Icon name={r.icon} className="h-4 w-4 text-slate-400" />
              <span className="flex-1 text-slate-600">{r.label}</span>
              <span className="font-semibold text-slate-900 tabular-nums">{r.value}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Loi tat dang o bieu tuong */
export function QuickActions() {
  return (
    <Card title="Truy cập nhanh" className="h-full">
      <div className="grid grid-cols-3 gap-2">
        {QUICK_LINKS.map((q) => (
          <Link
            key={q.href}
            href={q.href}
            className="group flex flex-col items-center gap-2 rounded-xl px-1 py-3 text-center text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm transition group-hover:scale-105"
              style={{ background: `linear-gradient(135deg, ${q.color}, color-mix(in srgb, ${q.color} 70%, #000))` }}
            >
              <Icon name={q.icon} className="h-5 w-5" />
            </span>
            {q.label}
          </Link>
        ))}
      </div>
    </Card>
  );
}

/** Thong bao noi bo moi */
export function AnnouncementsCard({ items, title, seeAll, empty }: { items: AnnouncementBrief[]; title: string; seeAll: string; empty: string }) {
  return (
    <Card
      title={title}
      actions={
        <Link href="/announcements" className="text-xs font-medium text-brand-700 hover:underline">
          {seeAll}
        </Link>
      }
      className="h-full"
    >
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="-my-1 space-y-1">
          {items.slice(0, 4).map((a) => {
            const urgent = a.priority === 'urgent' || a.priority === 'high';
            return (
              <li key={a.id}>
                <Link href={`/announcements/${a.id}`} className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${urgent ? 'bg-red-50 text-red-700' : 'bg-brand-50 text-brand-700'}`}
                    aria-hidden="true"
                  >
                    <Icon name="megaphone" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-sm font-medium text-slate-800">{a.title}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                      {formatDate(a.published_at)}
                      {urgent && <span className="rounded bg-red-50 px-1.5 text-[10px] font-semibold text-red-700 uppercase">Quan trọng</span>}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const MONTH_SHORT = ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];

/** Ngay le sap toi: o lich ngay / thang */
export function HolidaysCard({ s }: { s: PersonalStats }) {
  return (
    <Card title="Ngày lễ sắp tới" className="h-full">
      {s.upcoming_holidays.length === 0 ? (
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100">
            <Icon name="calendar" className="h-5 w-5" />
          </span>
          Chưa có lịch nghỉ lễ
        </div>
      ) : (
        <ul className="space-y-3">
          {s.upcoming_holidays.slice(0, 4).map((h) => (
            <li key={h.holiday_date} className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-slate-200 text-center leading-none">
                <span className="w-full bg-red-500 py-0.5 text-[9px] font-semibold text-white uppercase">{MONTH_SHORT[Number(h.holiday_date.slice(5, 7)) - 1]}</span>
                <span className="flex-1 pt-1 text-base font-semibold text-slate-900">{h.holiday_date.slice(8, 10)}</span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-slate-800">{h.name}</span>
                <span className="text-xs text-slate-500">{formatDate(h.holiday_date)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
