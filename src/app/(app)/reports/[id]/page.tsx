import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { filterValuesFrom, getDataset, getDatasetMeta } from '@/lib/export/datasets';
import { formatCell, isNumericFormat } from '@/lib/export/format-cell';
import { findOr404, type PageParams, type PageSearchParams } from '@/lib/page';
import { canEditReport, getSavedReport, runSavedReport } from '@/services/saved-report.service';

export const metadata = { title: 'Xem báo cáo' };

export default async function ReportViewPage({ params, searchParams }: { params: PageParams; searchParams: PageSearchParams }) {
  const user = await requirePageAccess('reports');
  const { id } = await params;
  const sp = await searchParams;
  const report = await findOr404(getSavedReport(Number(id), user));
  const ds = getDataset(report.dataset_key);
  const meta = ds ? await getDatasetMeta(ds) : null;
  // Bo loc tren trang (override=1) ghi de bo loc da luu, khong thay doi bao cao
  const overrides = ds && sp.override === '1' ? filterValuesFrom(ds, sp) : null;
  const { result, filters } = await runSavedReport(report.id, user, overrides);

  const fields: FilterField[] = (meta?.filters ?? []).map((f) => ({
    name: f.name,
    label: f.label,
    type: f.type === 'year' || f.type === 'month' ? 'select' : f.type,
    options: f.options,
  }));
  const exportParams: Record<string, string> = {
    ...filters,
    columns: report.columns.join(','),
    title: report.name,
    ...(report.sort_column ? { sort: report.sort_column, dir: report.sort_direction } : {}),
  };
  const editable = canEditReport(report, user);
  const sumCols = result.columns.filter((c) => c.format === 'money');

  return (
    <>
      <PageHeader
        title={report.name}
        description={`${report.dataset_title}${report.description ? ` · ${report.description}` : ''}`}
        breadcrumbs={[{ label: 'Báo cáo', href: '/reports' }, { label: report.name }]}
        actions={
          <>
            {report.is_shared ? <Badge tone="purple">Chia sẻ</Badge> : <Badge tone="gray">Riêng tư</Badge>}
            <ExportButtons endpoint={`/api/exports/${report.dataset_key}`} params={exportParams} />
            {editable && (
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/reports/${report.id}/edit` },
                  { kind: 'separator' },
                  {
                    kind: 'delete',
                    endpoint: `/api/saved-reports/${report.id}`,
                    redirectTo: '/reports',
                    confirmTitle: 'Xóa báo cáo',
                    confirmMessage: `Báo cáo “${report.name}” cùng bộ lọc đã lưu sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                  },
                ]}
              />
            )}
          </>
        }
      />
      <Card flush>
        {fields.length > 0 && (
          <FilterBar basePath={`/reports/${report.id}`} hidden={{ override: '1' }} values={overrides ? sp : filters} fields={fields} />
        )}
        <p className="border-b border-slate-200 px-5 py-2 text-xs text-slate-500">
          {result.total} dòng{result.truncated ? ' · hiển thị 1.000 dòng đầu, tải Excel để xem đầy đủ' : ''}
          {overrides && ' · đang dùng bộ lọc tạm thời (không lưu vào báo cáo)'}
        </p>
        <div className="overflow-x-auto" data-tour="report-view-table">
          <table className="table-base">
            <thead>
              <tr>
                {result.columns.map((c) => (
                  <th key={c.key} className={isNumericFormat(c.format) ? 'text-right' : ''}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {result.rows.length === 0 && (
                <tr>
                  <td colSpan={result.columns.length || 1} className="py-10 text-center text-slate-400">
                    Không có dữ liệu phù hợp
                  </td>
                </tr>
              )}
              {result.rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50/70">
                  {result.columns.map((c) => (
                    <td key={c.key} className={`whitespace-nowrap ${isNumericFormat(c.format) ? 'text-right tabular-nums' : ''}`}>
                      {formatCell(r[c.key], c.format)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {sumCols.length > 0 && result.rows.length > 0 && (
              <tfoot className="bg-slate-50 font-medium">
                <tr>
                  {result.columns.map((c, i) => (
                    <td key={c.key} className={c.format === 'money' ? 'text-right tabular-nums' : ''}>
                      {c.format === 'money'
                        ? formatCell(
                            result.rows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0),
                            'money',
                          )
                        : i === 0
                          ? 'Tổng (các dòng đang hiển thị)'
                          : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
    </>
  );
}
