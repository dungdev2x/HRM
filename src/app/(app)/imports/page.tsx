import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { canImportType, listImportJobs } from '@/services/import.service';
import { IMPORT_STATUS_LABELS, IMPORT_TYPE_LABELS, IMPORT_TYPES } from '@/types/report';
import { ImportWizard } from './ImportWizard';

export const metadata = { title: 'Nhập dữ liệu' };

export default async function ImportsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('imports');
  const sp = await searchParams;
  const types = IMPORT_TYPES.filter((t) => canImportType(user, t));
  const jobs = await listImportJobs(spNumber(sp.page, 1)!, parsePageSize(sp.per_page));

  return (
    <>
      <PageHeader title="Nhập dữ liệu từ Excel" description="Nhập hàng loạt hồ sơ nhân viên, dữ liệu chấm công và phụ cấp" />
      <div className="space-y-6">
        {types.length > 0 ? (
          <ImportWizard types={types} />
        ) : (
          <Card>
            <EmptyState title="Bạn chưa có quyền nhập loại dữ liệu nào" description="Cần quyền quản lý phân hệ Nhân viên, Chấm công hoặc Phụ cấp" />
          </Card>
        )}
        <Card title="Lịch sử nhập" flush>
          <DataTable paginate={false}
            rows={jobs.items}
            rowKey={(j) => j.id}
            emptyText="Chưa có lần nhập nào"
            columns={[
              { key: 'created_at', header: 'Thời gian', render: (j) => formatDateTime(j.created_at) },
              { key: 'import_type', header: 'Loại', render: (j) => IMPORT_TYPE_LABELS[j.import_type] },
              { key: 'file_name', header: 'File' },
              { key: 'result', header: 'Kết quả', align: 'right', render: (j) => `${j.success_rows}/${j.total_rows}` },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (j) => (
                  <StatusBadge value={j.status} labels={IMPORT_STATUS_LABELS} tones={{ completed: 'green', partial: 'yellow', failed: 'red' }} />
                ),
              },
              {
                key: 'errors',
                header: 'Lỗi',
                render: (j) =>
                  j.errors && j.errors.length ? (
                    <details>
                      <summary className="cursor-pointer text-xs text-red-700">{j.error_rows} dòng lỗi</summary>
                      <ul className="mt-1 max-w-md space-y-0.5 text-xs text-slate-600">
                        {j.errors.slice(0, 30).map((e) => (
                          <li key={e.row}>
                            Dòng {e.row}: {e.messages.join('; ')}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    '—'
                  ),
              },
              { key: 'created_by_name', header: 'Người nhập' },
            ]}
          />
          <Pagination basePath="/imports" searchParams={sp} page={jobs.page} totalPages={jobs.totalPages} total={jobs.total} />
        </Card>
      </div>
    </>
  );
}
