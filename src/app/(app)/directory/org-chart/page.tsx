import { SegmentedNav } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import type { PageSearchParams } from '@/lib/page';
import { getDepartmentOrgChart, getPeopleOrgChart } from '@/services/directory.service';
import { OrgChart } from './OrgChart';

export const metadata = { title: 'Sơ đồ tổ chức' };

export default async function OrgChartPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('directory');
  const sp = await searchParams;
  const byDepartment = sp.mode === 'departments';
  const roots = byDepartment ? await getDepartmentOrgChart() : await getPeopleOrgChart();
  return (
    <>
      <PageHeader
        title="Sơ đồ tổ chức"
        description={byDepartment ? 'Theo cây phòng ban: trưởng phòng và tổng nhân sự (gồm phòng ban con)' : 'Theo quan hệ quản lý trực tiếp'}
        actions={
          <SegmentedNav
            label="Kiểu sơ đồ"
            items={[
              { href: '/directory/org-chart', label: 'Theo quản lý', active: !byDepartment },
              { href: '/directory/org-chart?mode=departments', label: 'Theo phòng ban', active: byDepartment },
            ]}
          />
        }
      />
      <OrgChart roots={roots} countLabel={byDepartment ? 'nhân sự' : 'cấp dưới'} />
    </>
  );
}
