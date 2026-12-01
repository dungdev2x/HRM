import Link from 'next/link';
import { ActionButton } from '@/components/ui/ActionButton';
import { Card } from '@/components/ui/Card';
import { SegmentedNav } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getCultureSummary, listFeed } from '@/services/social.service';
import { EOM_STATUS_LABELS } from '@/types/social';
import { SocialFeed } from './SocialFeed';

export const metadata = { title: 'Bảng tin' };

export default async function SocialPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('social');
  const sp = await searchParams;
  const scope = sp.scope === 'department' ? 'department' : 'all';
  const canManage = can(user.role, 'social', 'manage');
  const [feed, summary] = await Promise.all([listFeed(user, { scope }), getCultureSummary()]);

  return (
    <>
      <PageHeader
        title="Bảng tin nội bộ"
        description="Chia sẻ tin vui, chúc mừng sinh nhật, kỷ niệm ngày vào làm và vinh danh đồng nghiệp"
        actions={
          <>
            <SegmentedNav
              label="Phạm vi bảng tin"
              items={[
                { href: '/social', label: 'Toàn công ty', active: scope === 'all' },
                { href: '/social?scope=department', label: 'Phòng ban của tôi', active: scope === 'department' },
              ]}
            />
            {canManage && (
              <ActionButton endpoint="/api/social/celebrations" body={{}} size="md">
                Tạo lời chúc hôm nay
              </ActionButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SocialFeed key={scope} initial={feed} scope={scope} canManage={canManage} userName={user.full_name} />
        </div>
        <aside className="space-y-6">
          <Card title="🏆 Nhân viên của tháng">
            {summary.eom ? (
              <div className="text-sm">
                <p className="text-slate-500">
                  Tháng {summary.eom.month}/{summary.eom.year} · {EOM_STATUS_LABELS[summary.eom.status]} · {summary.eom.vote_count} phiếu
                </p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {summary.eom.status === 'closed' ? summary.eom.leader_or_winner ?? 'Chưa có người thắng' : 'Đang bình chọn...'}
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Chưa có đợt bình chọn.</p>
            )}
            <Link href="/social/employee-of-month" className="mt-3 inline-block text-sm text-brand-700 hover:underline">
              Bình chọn ngay →
            </Link>
          </Card>
          <Card title="⭐ Điểm cao tháng này">
            {summary.top_points_this_month.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có điểm thưởng trong tháng.</p>
            ) : (
              <ol className="space-y-2 text-sm">
                {summary.top_points_this_month.map((t, i) => (
                  <li key={t.employee_id} className="flex items-center justify-between">
                    <span>
                      <span aria-hidden="true">{['🥇', '🥈', '🥉'][i]}</span> {t.full_name}
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">{t.points.toLocaleString('vi-VN')}</span>
                  </li>
                ))}
              </ol>
            )}
            <Link href="/points" className="mt-3 inline-block text-sm text-brand-700 hover:underline">
              Điểm thưởng & đổi quà →
            </Link>
          </Card>
          <Card title="Gợi ý">
            <ul className="list-inside list-disc space-y-1 text-sm text-slate-600">
              <li>Bài chúc mừng sinh nhật và kỷ niệm ngày vào làm được tự động đăng mỗi sáng.</li>
              <li>Bình luận vào bài chúc mừng để gửi lời chúc tới đồng nghiệp.</li>
              <li>{summary.posts_this_week} bài viết mới trong tuần này.</li>
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
