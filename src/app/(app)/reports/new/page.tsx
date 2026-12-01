import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { datasetsFor, getDatasetMeta } from '@/lib/export/datasets';
import { can } from '@/lib/permissions';
import type { PageSearchParams } from '@/lib/page';
import { ReportBuilder } from '../ReportBuilder';

export const metadata = { title: 'Tạo báo cáo' };

export default async function NewReportPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('reports');
  const sp = await searchParams;
  const metas = await Promise.all(datasetsFor(user).map(getDatasetMeta));
  // Cho phep mo san 1 bo du lieu: /reports/new?dataset=employees
  const ordered = sp.dataset ? [...metas.filter((m) => m.key === sp.dataset), ...metas.filter((m) => m.key !== sp.dataset)] : metas;
  return (
    <>
      <PageHeader
        title="Tạo báo cáo"
        description="Chọn bộ dữ liệu, cột và bộ lọc; xem trước kết quả rồi lưu để dùng lại"
        breadcrumbs={[{ label: 'Báo cáo', href: '/reports' }, { label: 'Tạo mới' }]}
      />
      <ReportBuilder datasets={ordered} canShare={can(user.role, 'reports', 'manage')} />
    </>
  );
}
