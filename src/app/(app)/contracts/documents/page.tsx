import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { canManageDocuments, listDocuments } from '@/services/document.service';
import { toOptions } from '@/types';
import { GENERATED_DOCUMENT_STATUS_LABELS } from '@/types/document';

export const metadata = { title: 'Văn bản' };

/** Danh sach van ban: HR thay tat ca, nhan vien thay van ban cua minh (cho ky / da ky) */
export default async function DocumentsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess();
  const sp = await searchParams;
  const manage = canManageDocuments(user);
  const result = await listDocuments(
    { search: sp.search, status: sp.status, employee_id: spNumber(sp.employee_id), contract_id: spNumber(sp.contract_id) },
    user,
    spNumber(sp.page, 1)!,
    parsePageSize(sp.per_page),
  );

  return (
    <>
      <PageHeader
        title={manage ? 'Văn bản đã tạo' : 'Văn bản của tôi'}
        description={manage ? 'Hợp đồng, phụ lục, quyết định đã tạo từ mẫu' : 'Văn bản công ty gửi cho bạn ký và lưu trữ'}
        breadcrumbs={manage ? [{ label: 'Mẫu hợp đồng', href: '/contracts/templates' }, { label: 'Văn bản' }] : undefined}
        actions={manage && <LinkButton href="/contracts/documents/new">+ Tạo văn bản</LinkButton>}
      />
      <Card flush>
        <FilterBar
          basePath="/contracts/documents"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tiêu đề, nhân viên, số HĐ' },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(GENERATED_DOCUMENT_STATUS_LABELS) },
          ]}
        />
        <DataTable paginate={false}
          rows={result.items}
          rowKey={(r) => r.id}
          emptyText="Chưa có văn bản"
          columns={[
            {
              key: 'title',
              header: 'Văn bản',
              render: (r) => (
                <Link href={`/contracts/documents/${r.id}`} className="font-medium text-brand-700 hover:underline">
                  {r.title}
                </Link>
              ),
            },
            { key: 'employee_name', header: 'Nhân viên', render: (r) => `${r.employee_name} (${r.employee_code})` },
            { key: 'contract_no', header: 'Hợp đồng' },
            { key: 'template_name', header: 'Mẫu' },
            { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={GENERATED_DOCUMENT_STATUS_LABELS} tones={{ pending_signature: 'yellow', signed: 'green' }} /> },
            { key: 'signed_at', header: 'Ký lúc', render: (r) => formatDateTime(r.signed_at) },
            { key: 'created_at', header: 'Tạo lúc', render: (r) => formatDateTime(r.created_at) },
          ]}
        />
        <Pagination basePath="/contracts/documents" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
