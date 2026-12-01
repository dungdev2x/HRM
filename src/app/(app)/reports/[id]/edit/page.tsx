import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { datasetsFor, getDatasetMeta } from '@/lib/export/datasets';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { canEditReport, getSavedReport } from '@/services/saved-report.service';
import { ReportBuilder } from '../../ReportBuilder';

export const metadata = { title: 'Sửa báo cáo' };

export default async function EditReportPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('reports');
  const { id } = await params;
  const report = await findOr404(getSavedReport(Number(id), user));
  if (!canEditReport(report, user)) redirect('/forbidden');
  const metas = await Promise.all(datasetsFor(user).map(getDatasetMeta));
  return (
    <>
      <PageHeader
        title={`Sửa báo cáo: ${report.name}`}
        breadcrumbs={[{ label: 'Báo cáo', href: '/reports' }, { label: report.name, href: `/reports/${report.id}` }, { label: 'Sửa' }]}
      />
      <ReportBuilder
        datasets={metas}
        canShare={can(user.role, 'reports', 'manage')}
        initial={{
          id: report.id,
          name: report.name,
          description: report.description,
          dataset_key: report.dataset_key,
          columns: report.columns,
          filters: report.filters,
          sort_column: report.sort_column,
          sort_direction: report.sort_direction,
          is_shared: report.is_shared,
        }}
      />
    </>
  );
}
