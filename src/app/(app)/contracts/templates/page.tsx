import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { listTemplates } from '@/services/document.service';
import { toOptions } from '@/types';
import { DOCUMENT_TEMPLATE_TYPE_LABELS } from '@/types/document';

export const metadata = { title: 'Mẫu hợp đồng & văn bản' };

export default async function DocumentTemplatesPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('contracts', 'manage');
  const sp = await searchParams;
  const rows = await listTemplates({ search: sp.search, doc_type: sp.doc_type, is_active: sp.is_active });

  return (
    <>
      <PageHeader
        title="Mẫu hợp đồng & văn bản"
        description="Soạn mẫu có trường trộn, tạo văn bản cho nhân viên, xuất Word / PDF và gửi ký điện tử nội bộ"
        actions={
          <>
            <LinkButton href="/contracts/documents" variant="secondary">
              Văn bản đã tạo
            </LinkButton>
            <span data-tour="template-create">
              <LinkButton href="/contracts/templates/new">+ Tạo mẫu</LinkButton>
            </span>
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/contracts/templates"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã hoặc tên mẫu' },
            { name: 'doc_type', label: 'Loại', type: 'select', options: toOptions(DOCUMENT_TEMPLATE_TYPE_LABELS) },
            { name: 'is_active', label: 'Trạng thái', type: 'select', options: [{ value: '1', label: 'Đang dùng' }, { value: '0', label: 'Ngừng dùng' }] },
          ]}
        />
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          emptyText="Chưa có mẫu văn bản"
          columns={[
            { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
            {
              key: 'name',
              header: 'Tên mẫu',
              render: (r) => (
                <div>
                  <Link href={`/contracts/templates/${r.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.name}
                  </Link>
                  {r.description && <p className="text-xs text-slate-500">{r.description}</p>}
                </div>
              ),
            },
            { key: 'doc_type', header: 'Loại', render: (r) => <Badge tone="blue">{DOCUMENT_TEMPLATE_TYPE_LABELS[r.doc_type]}</Badge> },
            { key: 'document_count', header: 'Đã dùng', align: 'right', render: (r) => `${r.document_count} văn bản` },
            { key: 'is_active', header: 'Trạng thái', render: (r) => <BooleanBadge value={r.is_active} yes="Đang dùng" no="Ngừng" /> },
            { key: 'updated_at', header: 'Cập nhật', render: (r) => formatDateTime(r.updated_at) },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (r) => (
                <ActionMenu
                  items={[
                    { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/contracts/templates/${r.id}` },
                    { kind: 'separator' },
                    {
                      kind: 'delete',
                      endpoint: `/api/document-templates/${r.id}`,
                      confirmTitle: 'Xóa mẫu văn bản',
                      confirmMessage: `Mẫu “${r.name}” sẽ bị xóa vĩnh viễn và không thể dùng để tạo văn bản mới. Thao tác này không thể hoàn tác.`,
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
