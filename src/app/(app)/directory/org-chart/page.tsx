import { AsOfDateControl } from '@/components/employee-changes/AsOfDateControl';
import { SegmentedNav } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, todayString } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { getDepartmentOrgChart, getPeopleOrgChart } from '@/services/directory.service';
import { OrgChart } from './OrgChart';

export const metadata = { title: 'Sơ đồ tổ chức' };

export default async function OrgChartPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('directory');
  const sp = await searchParams;
  const byDepartment = sp.mode === 'departments';
  const today = todayString();
  // "Xem tai ngay": ?as_of=YYYY-MM-DD -> dung lai so do theo ho so tai ngay do
  const asOf = sp.as_of && /^\d{4}-\d{2}-\d{2}$/.test(sp.as_of) && sp.as_of !== today ? sp.as_of : undefined;
  const roots = byDepartment ? await getDepartmentOrgChart(asOf) : await getPeopleOrgChart(asOf);
  const keep = asOf ? `as_of=${asOf}` : '';
  return (
    <>
      <PageHeader
        title="Sơ đồ tổ chức"
        description={byDepartment ? 'Theo phòng ban, kèm trưởng phòng và tổng nhân sự' : 'Theo quan hệ quản lý trực tiếp'}
        actions={
          <SegmentedNav
            label="Kiểu sơ đồ"
            items={[
              { href: `/directory/org-chart${keep ? `?${keep}` : ''}`, label: 'Theo quản lý', active: !byDepartment },
              { href: `/directory/org-chart?mode=departments${keep ? `&${keep}` : ''}`, label: 'Theo phòng ban', active: byDepartment },
            ]}
          />
        }
      />
      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <AsOfDateControl key={asOf ?? 'today'} value={asOf ?? null} today={today} slider />
        {asOf && (
          <p className="text-sm text-slate-600">
            {asOf < today
              ? `Sơ đồ tại ngày ${formatDate(asOf)}, dựng lại từ quá trình công tác.`
              : `Sơ đồ dự kiến ngày ${formatDate(asOf)}, gồm các quyết định đã lên lịch.`}
            {byDepartment && ' Cây phòng ban và trưởng phòng theo hiện tại.'}
          </p>
        )}
      </div>
      <OrgChart key={`${byDepartment ? 'd' : 'p'}-${asOf ?? 'today'}`} roots={roots} countLabel={byDepartment ? 'nhân sự' : 'cấp dưới'} />
    </>
  );
}
