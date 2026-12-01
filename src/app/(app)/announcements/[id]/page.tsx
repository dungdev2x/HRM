import { redirect } from 'next/navigation';
import { ActionButton, DeleteButton } from '@/components/ui/ActionButton';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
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
              <ActionButton
                endpoint={`/api/announcements/${announcement.id}/publish`}
                body={{ publish: !announcement.published_at }}
                variant={announcement.published_at ? 'secondary' : 'success'}
                size="md"
              >
                {announcement.published_at ? 'Gỡ về nháp' : 'Đăng ngay'}
              </ActionButton>
              <LinkButton href={`/announcements/${announcement.id}/edit`} variant="secondary">
                Sửa
              </LinkButton>
              <DeleteButton endpoint={`/api/announcements/${announcement.id}`} redirectTo="/announcements" />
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
