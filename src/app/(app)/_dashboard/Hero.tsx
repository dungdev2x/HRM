import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/layout/icons';
import { formatNumber } from '@/lib/format';
import type { PersonalStats } from '@/services/dashboard.service';
import { TodayAttendancePanel } from '../TodayAttendancePanel';

/** Tren nen mau chu dao: giu "white" la trang that ca o che do toi */
const HERO_VARS = { '--color-white': '#fff' } as CSSProperties;

/** Gio hien tai theo mui gio Viet Nam */
function vnHour(): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hour12: false }).format(new Date()));
}

function greeting(): string {
  const h = vnHour();
  if (h < 11) return 'Chào buổi sáng';
  if (h < 14) return 'Chào buổi trưa';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

/** Ten goi (tu cuoi trong ho ten tieng Viet) */
function givenName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}

function longDate(): string {
  const s = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Chip({ icon, children, href }: { icon: IconName; children: ReactNode; href?: string }) {
  const cls = 'inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/20 backdrop-blur transition';
  const body = (
    <>
      <Icon name={icon} className="h-3.5 w-3.5 text-white/80" />
      {children}
    </>
  );
  return href ? (
    <Link href={href} className={`${cls} hover:bg-white/20`}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}

/** Banner dau trang bang dieu khien: loi chao + tom tat nhanh + cham cong */
export function DashboardHero({
  fullName,
  roleName,
  employeeId,
  personal,
}: {
  fullName: string;
  roleName: string;
  employeeId: number | null;
  personal: PersonalStats | null;
}) {
  return (
    <section
      className="relative overflow-hidden rounded-2xl text-white shadow-lg shadow-brand-600/20"
      style={{
        ...HERO_VARS,
        backgroundImage: 'linear-gradient(120deg, var(--brand-strong) 0%, var(--brand-base) 55%, color-mix(in srgb, var(--brand-base) 70%, #ec4899) 100%)',
      }}
    >
      {/* Trang tri */}
      <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-white/15 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-black/10 blur-3xl" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.08]"
        style={{ backgroundImage: 'radial-gradient(rgb(255 255 255) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
        aria-hidden="true"
      />

      <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-white/75">{longDate()}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {greeting()}, {givenName(fullName)}!
          </h1>
          <p className="mt-1 text-sm text-white/80">
            {fullName} · {roleName}
          </p>
          {personal && (
            <div className="mt-5 flex flex-wrap gap-2">
              {personal.approvals_waiting > 0 && (
                <Chip icon="inbox" href="/approvals">
                  {personal.approvals_waiting} đơn chờ bạn duyệt
                </Chip>
              )}
              <Chip icon="documentChart" href="/leave">
                {personal.pending_requests} đơn của bạn đang chờ duyệt
              </Chip>
              <Chip icon="calendar" href="/leave/balances">
                {personal.annual_leave_remaining !== null ? `${formatNumber(personal.annual_leave_remaining)} ngày phép còn lại` : 'Xem quỹ phép'}
              </Chip>
              <Chip icon="clock" href="/attendance">
                {formatNumber(personal.month_work_days)} ngày công tháng này
              </Chip>
            </div>
          )}
        </div>
        {employeeId && (
          <div data-tour="dashboard-checkin" className="shrink-0">
            <TodayAttendancePanel employeeId={employeeId} variant="hero" />
          </div>
        )}
      </div>
    </section>
  );
}
