import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { EmptyState } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime, toDateTimeString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { listAnnouncements } from '@/services/announcement.service';
import { ANNOUNCEMENT_CATEGORY_LABELS, PRIORITY_LABELS, toOptions, type AnnouncementWithNames } from '@/types';

export const metadata = { title: 'Thông báo nội bộ' };

function stateOf(a: AnnouncementWithNames, now: string): 'draft' | 'scheduled' | 'expired' | 'published' {
  if (!a.published_at) return 'draft';
  if (a.published_at > now) return 'scheduled';
  if (a.expires_at && a.expires_at <= now) return 'expired';
  return 'published';
}

const STATE_LABEL: Record<ReturnType<typeof stateOf>, string> = {
  draft: 'Nháp',
  scheduled: 'Hẹn giờ',
  expired: 'Hết hạn',
  published: 'Đang hiển thị',
};

export default async function AnnouncementsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('announcements');
  const sp = await searchParams;
  const canManage = can(user.role, 'announcements', 'manage');
  const result = await listAnnouncements(user, {
    search: sp.search,
    category: sp.category,
    state: sp.state,
    page: spNumber(sp.page, 1),
    pageSize: parsePageSize(sp.per_page),
  });
  const now = toDateTimeString(new Date());

  const filters: FilterField[] = [
    { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tiêu đề hoặc nội dung' },
    { name: 'category', label: 'Danh mục', type: 'select', options: toOptions(ANNOUNCEMENT_CATEGORY_LABELS) },
  ];
  if (canManage) {
    filters.push({
      name: 'state',
      label: 'Tình trạng',
      type: 'select',
      options: [
        { value: 'published', label: 'Đang hiển thị' },
        { value: 'draft', label: 'Nháp hoặc hẹn giờ' },
        { value: 'expired', label: 'Hết hạn' },
      ],
    });
  }

  return (
    <>
      <PageHeader
        title="Thông báo nội bộ"
        description="Tin tức, chính sách và sự kiện của công ty"
        actions={canManage && <LinkButton href="/announcements/new">+ Tạo thông báo</LinkButton>}
      />
      <Card flush>
        <FilterBar basePath="/announcements" values={sp} fields={filters} />
        {result.items.length === 0 ? (
          <EmptyState title="Chưa có thông báo" description="Thông báo mới sẽ hiển thị tại đây" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {result.items.map((a) => {
              const state = stateOf(a, now);
              return (
                <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 hover:bg-slate-50/70">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {a.is_pinned && <Badge tone="purple">Ghim</Badge>}
                      <StatusBadge value={a.priority} labels={PRIORITY_LABELS} />
                      <Badge tone="gray">{ANNOUNCEMENT_CATEGORY_LABELS[a.category]}</Badge>
                      {canManage && state !== 'published' && <Badge tone={state === 'expired' ? 'orange' : 'yellow'}>{STATE_LABEL[state]}</Badge>}
                    </div>
                    <Link href={`/announcements/${a.id}`} className="mt-1 block text-base font-medium text-slate-800 hover:text-brand-700">
                      {a.title}
                    </Link>
                    <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{a.content}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {a.published_at ? formatDateTime(a.published_at) : `Tạo ${formatDateTime(a.created_at)}`}
                      {' · '}
                      {a.department_name ?? 'Toàn công ty'}
                      {a.creator_name ? ` · ${a.creator_name}` : ''}
                    </p>
                  </div>
                  {canManage && (
                    <ActionMenu
                      items={[
                        state === 'draft' || state === 'scheduled'
                          ? {
                              kind: 'action',
                              label: 'Đăng ngay',
                              icon: 'send',
                              endpoint: `/api/announcements/${a.id}/publish`,
                              body: { publish: true },
                              confirmTitle: 'Đăng thông báo',
                              confirmMessage: 'Thông báo sẽ hiển thị ngay với người nhận và được gửi kèm thông báo đẩy.',
                              confirmLabel: 'Đăng ngay',
                            }
                          : {
                              kind: 'action',
                              label: 'Gỡ về bản nháp',
                              icon: 'refresh',
                              endpoint: `/api/announcements/${a.id}/publish`,
                              body: { publish: false },
                              confirmTitle: 'Gỡ thông báo',
                              confirmMessage: 'Thông báo sẽ ngừng hiển thị với người nhận và chuyển về trạng thái nháp. Bạn có thể đăng lại bất cứ lúc nào.',
                              confirmLabel: 'Gỡ thông báo',
                              tone: 'warning',
                            },
                        { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/announcements/${a.id}/edit` },
                        { kind: 'separator' },
                        { kind: 'delete', endpoint: `/api/announcements/${a.id}`, confirmTitle: 'Xóa thông báo', confirmMessage: `Thông báo “${a.title}” sẽ bị xóa vĩnh viễn và không thể khôi phục.` },
                      ]}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/announcements" searchParams={sp} />
      </Card>
    </>
  );
}
