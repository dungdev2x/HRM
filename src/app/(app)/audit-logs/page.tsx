import { ExportButtons } from '@/components/ui/ExportButtons';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { auditDistinctValues, listAuditLogs } from '@/services/audit.service';

export const metadata = { title: 'Nhật ký hệ thống' };

export default async function AuditLogsPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('audit');
  const sp = await searchParams;
  const [result, distinct] = await Promise.all([
    listAuditLogs(
      { search: sp.search, entity: sp.entity, action: sp.action, from: sp.from, to: sp.to },
      spNumber(sp.page, 1)!,
      parsePageSize(sp.per_page),
    ),
    auditDistinctValues(),
  ]);

  return (
    <>
      <PageHeader
        title="Nhật ký hệ thống"
        description="Lịch sử thao tác của người dùng trên hệ thống"
        actions={<ExportButtons endpoint="/api/exports/audit_logs" params={sp} />}
      />
      <Card flush>
        <FilterBar
          basePath="/audit-logs"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Người dùng, mô tả' },
            { name: 'entity', label: 'Đối tượng', type: 'select', options: distinct.entities.map((v) => ({ value: v, label: v })) },
            { name: 'action', label: 'Hành động', type: 'select', options: distinct.actions.map((v) => ({ value: v, label: v })) },
            { name: 'from', label: 'Từ ngày', type: 'date' },
            { name: 'to', label: 'Đến ngày', type: 'date' },
          ]}
        />
        <DataTable paginate={false}
          rows={result.items}
          rowKey={(r) => r.id}
          columns={[
            { key: 'created_at', header: 'Thời gian', render: (r) => formatDateTime(r.created_at) },
            { key: 'user_name', header: 'Người thực hiện', render: (r) => r.user_name ?? 'Hệ thống' },
            { key: 'action', header: 'Hành động', render: (r) => <Badge tone="blue">{r.action}</Badge> },
            { key: 'entity', header: 'Đối tượng', render: (r) => `${r.entity}${r.entity_id ? ` #${r.entity_id}` : ''}` },
            {
              key: 'changes',
              header: 'Chi tiết',
              render: (r) =>
                r.changes ? (
                  <details>
                    <summary className="cursor-pointer text-xs text-brand-700">Xem dữ liệu</summary>
                    <pre className="mt-1 max-w-md overflow-x-auto rounded bg-slate-50 p-2 text-[11px]">{JSON.stringify(r.changes, null, 2)}</pre>
                  </details>
                ) : (
                  (r.description ?? '—')
                ),
            },
            { key: 'ip_address', header: 'IP' },
          ]}
        />
        <Pagination basePath="/audit-logs" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
