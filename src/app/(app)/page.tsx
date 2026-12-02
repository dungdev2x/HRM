import { Card } from '@/components/ui/Card';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getAdminStats, getFinanceStats, getHrStats, getManagerStats, getPersonalStats } from '@/services/dashboard.service';
import { getHrReport } from '@/services/report.service';
import { getEngagementSummary } from '@/services/engagement.service';
import { getCultureSummary } from '@/services/social.service';
import { CultureSection } from './_dashboard/CultureSection';
import { getT } from '@/i18n/server';
import { AdminSection, AnalyticsSection } from './_dashboard/AnalyticsSection';
import { DashboardHero } from './_dashboard/Hero';
import { AnnouncementsCard, GrowthCard, HolidaysCard, LeaveBalanceCard, PersonalKpis, QuickActions } from './_dashboard/PersonalSection';
import { FinanceSection, HrSection, ManagerSection } from './_dashboard/RoleSections';
import { DashboardSection } from './_dashboard/ui';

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
      <div className="space-y-10">
        {/* Banner: loi chao + tom tat + cham cong */}
        <DashboardHero fullName={user.full_name} roleName={user.role_name} employeeId={user.employee_id} personal={personal} />

        {/* Khoi "Cua toi": cac hang co chieu cao dong deu (the trong cung hang keo gian bang nhau) */}
        {personal ? (
          <div className="space-y-6">
            <div data-tour="dashboard-my-kpis">
              <DashboardSection title={t('dash.mine')}>
                <PersonalKpis s={personal} />
              </DashboardSection>
            </div>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              <QuickActions />
              <AnnouncementsCard items={personal.announcements} title={t('dash.news')} seeAll={t('dash.see_all')} empty={t('dash.no_news')} />
              <div className="md:col-span-2 xl:col-span-1 [&>section]:h-full">
                <HolidaysCard s={personal} />
              </div>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <LeaveBalanceCard s={personal} />
              <GrowthCard s={personal} />
            </div>
          </div>
        ) : (
          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <p className="text-sm text-slate-500">{t('dash.no_employee')}</p>
            </Card>
            <AnnouncementsCard items={[]} title={t('dash.news')} seeAll={t('dash.see_all')} empty={t('dash.no_news')} />
          </div>
        )}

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
