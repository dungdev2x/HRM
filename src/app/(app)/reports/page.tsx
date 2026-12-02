import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { datasetsFor } from '@/lib/export/datasets';
import { formatDateTime } from '@/lib/format';
import { canEditReport, listSavedReports } from '@/services/saved-report.service';

export const metadata = { title: 'Báo cáo' };

/** Bao cao tu tao + xuat nhanh moi bo du lieu */
export default async function ReportsPage() {
  const user = await requirePageAccess('reports');
  const [reports, datasets] = await Promise.all([listSavedReports(user), Promise.resolve(datasetsFor(user))]);
  const groups = Array.from(new Set(datasets.map((d) => d.group)));

  return (
    <>
      <PageHeader
        title="Báo cáo"
        description="Tạo báo cáo theo nhu cầu, lưu bộ lọc để dùng lại và xuất Excel / PDF"
        actions={
          <span data-tour="reports-create">
            <LinkButton href="/reports/new">+ Tạo báo cáo</LinkButton>
          </span>
        }
      />
      <div className="space-y-6">
        <Card title={`Báo cáo đã lưu (${reports.length})`} flush>
          <div data-tour="reports-table">
            <DataTable
              rows={reports}
              rowKey={(r) => r.id}
              emptyText="Chưa có báo cáo nào. Bấm “Tạo báo cáo” để bắt đầu."
              columns={[
                {
                  key: 'name',
                  header: 'Tên báo cáo',
                  render: (r) => (
                    <div>
                      <Link href={`/reports/${r.id}`} className="font-medium text-brand-700 hover:underline">
                        {r.name}
                      </Link>
                      {r.description && <p className="text-xs text-slate-500">{r.description}</p>}
                    </div>
                  ),
                },
                { key: 'dataset_title', header: 'Bộ dữ liệu' },
                { key: 'columns', header: 'Số cột', align: 'right', render: (r) => r.columns.length },
                {
                  key: 'is_shared',
                  header: 'Phạm vi',
                  render: (r) => (r.is_shared ? <Badge tone="purple">Chia sẻ</Badge> : <Badge tone="gray">Riêng tư</Badge>),
                },
                { key: 'owner_name', header: 'Người tạo' },
                { key: 'updated_at', header: 'Cập nhật', render: (r) => formatDateTime(r.updated_at) },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (r) => (
                    <ActionMenu
                      items={[
                        { kind: 'link', label: 'Xem báo cáo', icon: 'view', href: `/reports/${r.id}` },
                        canEditReport(r, user) && { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/reports/${r.id}/edit` },
                        canEditReport(r, user) && { kind: 'separator' },
                        canEditReport(r, user) && {
                          kind: 'delete',
                          endpoint: `/api/saved-reports/${r.id}`,
                          confirmTitle: 'Xóa báo cáo',
                          confirmMessage: `Báo cáo “${r.name}” cùng bộ lọc đã lưu sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                        },
                      ]}
                    />
                  ),
                },
              ]}
            />
          </div>
        </Card>

        <Card title="Xuất nhanh dữ liệu" flush>
          <p className="border-b border-slate-200 px-5 py-3 text-sm text-slate-500">
            Tải toàn bộ dữ liệu (các cột mặc định, trong phạm vi bạn được xem). Muốn chọn cột hoặc lọc trước khi tải, hãy tạo báo cáo.
          </p>
          <div className="divide-y divide-slate-100" data-tour="reports-quick-export">
            {groups.map((g) => (
              <div key={g} className="px-5 py-3">
                <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">{g}</p>
                <ul className="grid gap-2 md:grid-cols-2">
                  {datasets
                    .filter((d) => d.group === g)
                    .map((d) => (
                      <li key={d.key} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-800">{d.title}</span>
                          <span className="block truncate text-xs text-slate-500">{d.description}</span>
                        </span>
                        <ExportButtons endpoint={`/api/exports/${d.key}`} />
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
