import Link from 'next/link';
import { assigneeText, CategoryBadge } from '@/components/processes/ProcessBits';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listProcessTemplates } from '@/services/process.service';
import { toOptions } from '@/types';
import { PROCESS_CATEGORY_LABELS } from '@/types/process';

export const metadata = { title: 'Mẫu quy trình' };

export default async function ProcessTemplatesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('processes');
  const sp = await searchParams;
  const canManage = can(user.role, 'processes', 'manage');
  const templates = await listProcessTemplates({ activeOnly: !canManage, search: sp.search, category: sp.category });

  return (
    <>
      <PageHeader
        title="Mẫu quy trình"
        description="Thiết kế quy trình nghiệp vụ dạng sơ đồ: các bước, nhánh duyệt / từ chối, người phụ trách và thời hạn từng bước. Sửa mẫu không ảnh hưởng các phiếu đang chạy."
        actions={canManage && <LinkButton href="/processes/templates/new">+ Thêm quy trình</LinkButton>}
      />
      <Card flush>
        <FilterBar
          basePath="/processes/templates"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên, mã quy trình' },
            { name: 'category', label: 'Nhóm', type: 'select', options: toOptions(PROCESS_CATEGORY_LABELS) },
          ]}
        />
        <DataTable
          rows={templates}
          rowKey={(t) => t.id}
          emptyText="Chưa có mẫu quy trình"
          columns={[
            {
              key: 'name',
              header: 'Quy trình',
              className: 'min-w-64',
              render: (t) => (
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canManage ? (
                      <Link href={`/processes/templates/${t.id}/edit`} className="font-medium text-brand-700 hover:underline">
                        {t.name}
                      </Link>
                    ) : (
                      <span className="font-medium text-slate-800">{t.name}</span>
                    )}
                    {!t.is_active && <Badge tone="gray">Ngừng dùng</Badge>}
                  </div>
                  <p className="text-xs text-slate-400">{t.code}</p>
                  {t.description && <p className="mt-0.5 line-clamp-2 max-w-md text-xs text-slate-500">{t.description}</p>}
                </div>
              ),
            },
            { key: 'category', header: 'Nhóm', render: (t) => <CategoryBadge category={t.category} color={t.color} /> },
            {
              key: 'steps',
              header: 'Các bước',
              render: (t) => (
                <ol className="flex max-w-xl flex-wrap items-center gap-1 text-xs text-slate-600">
                  {t.steps.map((s, i) => (
                    <li key={s.id} className="flex items-center gap-1">
                      {i > 0 && <span className="text-slate-300">→</span>}
                      <span
                        className={`rounded px-1.5 py-0.5 ${s.step_type === 'approval' ? 'bg-violet-50 text-violet-700' : 'bg-slate-100'}`}
                        title={`${assigneeText(s)} · ${s.duration_days} ngày`}
                      >
                        {s.name}
                      </span>
                    </li>
                  ))}
                  {t.has_branches && (
                    <li>
                      <Badge tone="orange">Có nhánh từ chối</Badge>
                    </li>
                  )}
                </ol>
              ),
            },
            {
              key: 'duration',
              header: 'Thời hạn',
              align: 'right',
              render: (t) => (
                <span className="whitespace-nowrap tabular-nums" title="Tổng thời hạn các bước trên đường chính (không tính làm lại)">
                  {t.main_days} ngày
                </span>
              ),
            },
            {
              key: 'usage',
              header: 'Phiếu',
              align: 'right',
              render: (t) => (
                <Link href={`/processes?template_id=${t.id}`} className="whitespace-nowrap text-slate-600 tabular-nums hover:text-brand-700">
                  {t.instance_count}
                  {t.running_count > 0 && <span className="text-blue-600"> ({t.running_count} đang chạy)</span>}
                </Link>
              ),
            },
            ...(canManage
              ? [
                  {
                    key: 'actions',
                    header: '',
                    align: 'right' as const,
                    render: (t: (typeof templates)[number]) => (
                      <ActionMenu
                        items={[
                          { kind: 'link', label: 'Sửa', icon: 'edit', href: `/processes/templates/${t.id}/edit` },
                          { kind: 'link', label: 'Nhân bản', icon: 'copy', href: `/processes/templates/new?from=${t.id}` },
                          { kind: 'separator' },
                          {
                            kind: 'delete',
                            endpoint: `/api/processes/templates/${t.id}`,
                            confirmTitle: 'Xóa mẫu quy trình',
                            confirmMessage: `Mẫu “${t.name}” sẽ bị xóa vĩnh viễn. ${t.instance_count > 0 ? `${t.instance_count} phiếu đã tạo từ mẫu vẫn được giữ nguyên.` : ''}`,
                          },
                        ]}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Card>
    </>
  );
}
