import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getAdminStats, getFinanceStats, getHrStats, getManagerStats, getPersonalStats } from '@/services/dashboard.service';
import { getHrReport } from '@/services/report.service';
import { getEngagementSummary } from '@/services/engagement.service';
import { getCultureSummary } from '@/services/social.service';
import { CultureSection } from './_dashboard/CultureSection';
import { getT } from '@/i18n/server';
import { AdminSection, AnalyticsSection } from './_dashboard/AnalyticsSection';
import { PersonalKpis, PersonalSide } from './_dashboard/PersonalSection';
import { FinanceSection, HrSection, ManagerSection } from './_dashboard/RoleSections';
import { DashboardSection } from './_dashboard/ui';
import { TodayAttendancePanel } from './TodayAttendancePanel';

export const metadata = { title: 'Bảng điều khiển' };

/**
 * Bang dieu khien (gop ca Bao cao).
 * Moi khoi hien thi theo QUYEN cua nguoi xem nen vai tro tuy chinh cung tu co khoi phu hop:
 * - Của tôi:           moi nguoi co ho so nhan vien
 * - Nhóm của tôi:      co quyen duyet nghi phep (khong phai HR quan ly toan bo)
 * - Nhân sự:           quan ly ho so nhan vien
 * - Lương & tài chính: quan ly luong hoac tai chinh
 * - Phân tích nhân sự: quyen xem bao cao
 * - Quản trị hệ thống: quyen xem nhat ky he thong
 */
export default async function DashboardPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('dashboard');
  const sp = await searchParams;
  const today = todayString();
  const t = await getT();
  const year = spNumber(sp.year, Number(today.slice(0, 4)))!;
  const month = spNumber(sp.month, Number(today.slice(5, 7)))!;

  const show = {
    personal: !!user.employee_id,
    hr: can(user.role, 'employees', 'manage'),
    manager: !!user.employee_id && can(user.role, 'leave', 'approve') && !can(user.role, 'leave', 'manage'),
    finance: can(user.role, 'payroll', 'manage') || can(user.role, 'finance', 'manage'),
    analytics: can(user.role, 'reports', 'view'),
    admin: can(user.role, 'audit', 'view'),
    culture: can(user.role, 'social', 'view'),
  };

  const [personal, manager, hr, finance, report, admin, culture, engagement] = await Promise.all([
    show.personal ? getPersonalStats(user) : null,
    show.manager && user.employee_id ? getManagerStats(user.employee_id) : null,
    show.hr ? getHrStats() : null,
    show.finance ? getFinanceStats() : null,
    show.analytics ? getHrReport(year, month) : null,
    show.admin ? getAdminStats() : null,
    show.culture ? getCultureSummary() : null,
    show.culture ? getEngagementSummary() : null,
  ]);

  return (
    <>
      <PageHeader
        title={t('dash.hello', { name: user.full_name })}
        description={t('dash.today', { role: user.role_name, date: formatDate(today) })}
      />
      <div className="space-y-10">
        {/* Cham cong + cua toi */}
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            {user.employee_id ? (
              <div data-tour="dashboard-checkin">
                <TodayAttendancePanel employeeId={user.employee_id} />
              </div>
            ) : (
              <Card>
                <p className="text-sm text-slate-500">
                  {t('dash.no_employee')}
                </p>
              </Card>
            )}
            {personal && (
              <div data-tour="dashboard-my-kpis">
                <DashboardSection title={t('dash.mine')}>
                  <PersonalKpis s={personal} />
                </DashboardSection>
              </div>
            )}
          </div>
          <div className="space-y-6">
            <Card
              title={t('dash.news')}
              actions={
                <Link href="/announcements" className="text-xs text-brand-700 hover:underline">
                  {t('dash.see_all')}
                </Link>
              }
            >
              {(personal?.announcements ?? []).length === 0 ? (
                <p className="text-sm text-slate-400">{t('dash.no_news')}</p>
              ) : (
                <ul className="space-y-2">
                  {personal?.announcements.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-2">
                      <Link href={`/announcements/${a.id}`} className="text-sm text-slate-700 hover:text-brand-700">
                        {(a.priority === 'urgent' || a.priority === 'high') && <span className="mr-1 text-red-600">●</span>}
                        {a.title}
                      </Link>
                      <span className="shrink-0 text-xs text-slate-400">{formatDateTime(a.published_at).slice(0, 10)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            {personal && <PersonalSide s={personal} />}
          </div>
        </div>

        {culture && engagement && (
          <CultureSection culture={culture} engagement={engagement} isHr={can(user.role, 'engagement', 'manage')} />
        )}
        {manager && <ManagerSection s={manager} />}
        {hr && <HrSection s={hr} />}
        {finance && <FinanceSection s={finance} year={Number(today.slice(0, 4))} />}
        {report && <AnalyticsSection r={report} month={month} />}
        {admin && <AdminSection s={admin} />}
      </div>
    </>
  );
}
