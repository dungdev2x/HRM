import { redirect } from 'next/navigation';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatNumber } from '@/lib/format';
import { findOr404, type PageParams, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getReviewCycle, listReviews } from '@/services/performance.service';
import {
  PERFORMANCE_RATINGS,
  REVIEW_CYCLE_STATUS_LABELS,
  REVIEW_CYCLE_TYPE_LABELS,
  REVIEW_STATUS_LABELS,
  toOptions,
  type PerformanceRating,
} from '@/types';
import { ReviewsTable } from '../../ReviewsTable';

export default async function ReviewCycleDetailPage({ params, searchParams }: { params: PageParams; searchParams: PageSearchParams }) {
  const user = await requirePageAccess('performance');
  const canManage = can(user.role, 'performance', 'manage');
  if (!canManage && !can(user.role, 'performance', 'approve')) redirect('/performance');
  const { id } = await params;
  const sp = await searchParams;
  const cycle = await findOr404(getReviewCycle(Number(id)));
  const reviews = await listReviews(user, { cycle_id: cycle.id, status: sp.status, search: sp.search });

  const ratingCounts = new Map<PerformanceRating, number>(PERFORMANCE_RATINGS.map((r) => [r, 0]));
  for (const r of reviews) if (r.rating) ratingCounts.set(r.rating, (ratingCounts.get(r.rating) ?? 0) + 1);
  const pending = reviews.filter((r) => r.status !== 'completed').length;

  return (
    <>
      <PageHeader
        title={cycle.name}
        description={`${REVIEW_CYCLE_TYPE_LABELS[cycle.cycle_type]} · ${formatDate(cycle.start_date)} - ${formatDate(cycle.end_date)}`}
        breadcrumbs={[{ label: 'Đánh giá hiệu suất', href: '/performance' }, { label: cycle.name }]}
        actions={
          canManage && (
            <>
              {cycle.status !== 'completed' && (
                <ActionButton
                  endpoint={`/api/review-cycles/${cycle.id}/generate`}
                  variant="primary"
                  size="md"
                  confirmTitle="Tạo phiếu đánh giá"
                  confirmMessage={`Hệ thống sẽ tạo phiếu đánh giá kỳ “${cycle.name}” cho tất cả nhân viên đang làm việc chưa có phiếu. Các phiếu đã có được giữ nguyên.`}
                  confirmLabel="Tạo phiếu"
                >
                  Tạo phiếu đánh giá cho tất cả nhân viên đang làm việc
                </ActionButton>
              )}
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/performance/cycles/${cycle.id}/edit` },
                  { kind: 'separator' },
                  {
                    kind: 'delete',
                    endpoint: `/api/review-cycles/${cycle.id}`,
                    redirectTo: '/performance',
                    confirmTitle: 'Xóa kỳ đánh giá',
                    confirmMessage: `Kỳ đánh giá “${cycle.name}” cùng các phiếu đánh giá liên quan sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                  },
                ]}
              />
            </>
          )
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Trạng thái" value={<StatusBadge value={cycle.status} labels={REVIEW_CYCLE_STATUS_LABELS} />} />
        <StatCard label="Số phiếu" value={cycle.review_count} hint={`${cycle.completed_count} đã hoàn thành`} tone="purple" />
        <StatCard label="Chưa hoàn thành" value={pending} tone="yellow" />
        <StatCard label="Điểm trung bình" value={formatNumber(cycle.average_score)} tone="green" />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span>Phân bố xếp loại:</span>
        {PERFORMANCE_RATINGS.map((r) => (
          <Badge key={r} tone={r === 'A' ? 'green' : r === 'B' ? 'blue' : r === 'C' ? 'yellow' : r === 'D' ? 'orange' : 'red'}>
            {r}: {ratingCounts.get(r) ?? 0}
          </Badge>
        ))}
      </div>
      <Card flush>
        <FilterBar
          basePath={`/performance/cycles/${cycle.id}`}
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm nhân viên', type: 'search', placeholder: 'Tên hoặc mã nhân viên' },
            { name: 'status', label: 'Trạng thái phiếu', type: 'select', options: toOptions(REVIEW_STATUS_LABELS) },
          ]}
        />
        <ReviewsTable rows={reviews} emptyText="Chưa có phiếu đánh giá. Bấm nút tạo phiếu để bắt đầu." />
      </Card>
    </>
  );
}
