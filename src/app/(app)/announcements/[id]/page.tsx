import { redirect } from 'next/navigation';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { ForbiddenError } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getAnnouncementForUser } from '@/services/announcement.service';
import { ANNOUNCEMENT_CATEGORY_LABELS, PRIORITY_LABELS, type AnnouncementWithNames } from '@/types';

export default async function AnnouncementDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('announcements');
  const { id } = await params;
  let announcement: AnnouncementWithNames;
  try {
    announcement = await findOr404(getAnnouncementForUser(Number(id), user));
  } catch (err) {
    if (err instanceof ForbiddenError) redirect('/forbidden');
    throw err;
  }
  const canManage = can(user.role, 'announcements', 'manage');

  return (
    <>
      <PageHeader
        title={announcement.title}
        breadcrumbs={[{ label: 'Thông báo nội bộ', href: '/announcements' }, { label: announcement.title }]}
        actions={
          canManage && (
            <>
              {!announcement.published_at && (
                <ActionButton
                  endpoint={`/api/announcements/${announcement.id}/publish`}
                  body={{ publish: true }}
                  variant="success"
                  size="md"
                  confirmTitle="Đăng thông báo"
                  confirmMessage="Thông báo sẽ hiển thị ngay với người nhận và được gửi kèm thông báo đẩy."
                  confirmLabel="Đăng ngay"
                >
                  Đăng ngay
                </ActionButton>
              )}
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  !!announcement.published_at && {
                    kind: 'action',
                    label: 'Gỡ về bản nháp',
                    icon: 'refresh',
                    endpoint: `/api/announcements/${announcement.id}/publish`,
                    body: { publish: false },
                    confirmTitle: 'Gỡ thông báo',
                    confirmMessage: 'Thông báo sẽ ngừng hiển thị với người nhận và chuyển về trạng thái nháp. Bạn có thể đăng lại bất cứ lúc nào.',
                    confirmLabel: 'Gỡ thông báo',
                    tone: 'warning',
                  },
                  { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/announcements/${announcement.id}/edit` },
                  { kind: 'separator' },
                  {
                    kind: 'delete',
                    endpoint: `/api/announcements/${announcement.id}`,
                    redirectTo: '/announcements',
                    confirmTitle: 'Xóa thông báo',
                    confirmMessage: `Thông báo “${announcement.title}” sẽ bị xóa vĩnh viễn và không thể khôi phục.`,
                  },
                ]}
              />
            </>
          )
        }
      />
      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-500">
          {announcement.is_pinned && <Badge tone="purple">Ghim</Badge>}
          <StatusBadge value={announcement.priority} labels={PRIORITY_LABELS} />
          <Badge tone="gray">{ANNOUNCEMENT_CATEGORY_LABELS[announcement.category]}</Badge>
          <span>· {announcement.department_name ?? 'Toàn công ty'}</span>
          <span>· {announcement.published_at ? `Đăng lúc ${formatDateTime(announcement.published_at)}` : 'Bản nháp'}</span>
          {announcement.expires_at && <span>· Hết hạn {formatDateTime(announcement.expires_at)}</span>}
          {announcement.creator_name && <span>· Người đăng: {announcement.creator_name}</span>}
        </div>
        <article className="prose max-w-none text-sm leading-relaxed whitespace-pre-line text-slate-800">{announcement.content}</article>
      </Card>
    </>
  );
}
