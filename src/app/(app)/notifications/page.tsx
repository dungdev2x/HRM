import Link from 'next/link';
import { ActionButton } from '@/components/ui/ActionButton';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { listNotifications } from '@/services/notification.service';
import type { BadgeTone } from '@/components/ui/Badge';
import type { NotificationType } from '@/types';

export const metadata = { title: 'Thông báo' };

const TYPE_TONE: Record<NotificationType, BadgeTone> = { info: 'blue', success: 'green', warning: 'yellow', approval: 'purple' };
const TYPE_LABEL: Record<NotificationType, string> = { info: 'Thông tin', success: 'Thành công', warning: 'Cảnh báo', approval: 'Phê duyệt' };

export default async function NotificationsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess();
  const sp = await searchParams;
  const result = await listNotifications(user.id, spNumber(sp.page, 1)!, parsePageSize(sp.per_page), sp.unread === '1');

  return (
    <>
      <PageHeader
        title="Thông báo của tôi"
        actions={
          <>
            <Link href={sp.unread === '1' ? '/notifications' : '/notifications?unread=1'} className="text-sm text-brand-700 hover:underline">
              {sp.unread === '1' ? 'Xem tất cả' : 'Chỉ xem chưa đọc'}
            </Link>
            <ActionButton endpoint="/api/notifications/read-all">Đánh dấu tất cả đã đọc</ActionButton>
          </>
        }
      />
      <Card flush>
        {result.items.length === 0 ? (
          <EmptyState title="Không có thông báo" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {result.items.map((n) => (
              <li key={n.id} className={`flex items-start justify-between gap-4 px-5 py-3 ${n.is_read ? '' : 'bg-brand-50/50'}`}>
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone={TYPE_TONE[n.notification_type]}>{TYPE_LABEL[n.notification_type]}</Badge>
                    {n.link ? (
                      <Link href={n.link} className="font-medium text-slate-800 hover:text-brand-700">
                        {n.title}
                      </Link>
                    ) : (
                      <span className="font-medium text-slate-800">{n.title}</span>
                    )}
                  </div>
                  {n.message && <p className="mt-1 text-sm text-slate-600">{n.message}</p>}
                  <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.created_at)}</p>
                </div>
                {!n.is_read && (
                  <ActionButton endpoint={`/api/notifications/${n.id}/read`} variant="ghost">
                    Đã đọc
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        )}
        <Pagination basePath="/notifications" searchParams={sp} page={result.page} totalPages={result.totalPages} total={result.total} />
      </Card>
    </>
  );
}
