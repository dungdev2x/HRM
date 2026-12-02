import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ProgressBar } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatNumber } from '@/lib/format';
import { can } from '@/lib/permissions';
import { listReviewCycles, listReviews } from '@/services/performance.service';
import { REVIEW_CYCLE_STATUS_LABELS, REVIEW_CYCLE_TYPE_LABELS, type ReviewCycleWithStats } from '@/types';
import { ReviewsTable } from './ReviewsTable';

export const metadata = { title: 'Đánh giá hiệu suất' };

export default async function PerformancePage() {
  const user = await requirePageAccess('performance');
  const canManage = can(user.role, 'performance', 'manage');
  const [cycles, reviews] = await Promise.all([listReviewCycles(), listReviews(user)]);

  const myReviews = reviews.filter((r) => r.employee_id === user.employee_id);
  const toReview = reviews.filter(
    (r) => r.reviewer_id !== null && r.reviewer_id === user.employee_id && r.employee_id !== user.employee_id && r.status !== 'completed',
  );

  const cycleColumns: Column<ReviewCycleWithStats>[] = [
    {
      key: 'name',
      header: 'Kỳ đánh giá',
      render: (r) => (
        <Link href={`/performance/cycles/${r.id}`} className="font-medium text-brand-700 hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: 'cycle_type', header: 'Loại', render: (r) => REVIEW_CYCLE_TYPE_LABELS[r.cycle_type] },
    { key: 'period', header: 'Thời gian', render: (r) => `${formatDate(r.start_date)} - ${formatDate(r.end_date)}` },
    { key: 'review_count', header: 'Số phiếu', align: 'right' },
    {
      key: 'progress',
      header: 'Hoàn thành',
      render: (r) => <ProgressBar value={r.review_count ? (r.completed_count / r.review_count) * 100 : 0} tone="green" />,
    },
    { key: 'average_score', header: 'Điểm TB', align: 'right', render: (r) => formatNumber(r.average_score) },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={REVIEW_CYCLE_STATUS_LABELS} /> },
  ];
  if (canManage) {
    cycleColumns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/performance/cycles/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/review-cycles/${r.id}`,
              confirmTitle: 'Xóa kỳ đánh giá',
              confirmMessage: `Kỳ đánh giá “${r.name}” cùng các phiếu đánh giá liên quan sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Đánh giá hiệu suất"
        description="Kỳ đánh giá, phiếu tự đánh giá và đánh giá của quản lý"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/performance_reviews" />
            {canManage && <LinkButton href="/performance/cycles/new">+ Tạo kỳ đánh giá</LinkButton>}
          </>
        }
      />
      <div className="space-y-6">
        {toReview.length > 0 && (
          <Card title={`Phiếu cần bạn đánh giá (${toReview.length})`} flush>
            <ReviewsTable rows={toReview} showCycle />
          </Card>
        )}
        <Card title="Phiếu đánh giá của tôi" flush>
          <ReviewsTable rows={myReviews} showCycle emptyText={user.employee_id ? 'Bạn chưa có phiếu đánh giá nào' : 'Tài khoản chưa liên kết hồ sơ nhân viên'} />
        </Card>
        {(canManage || cycles.length > 0) && (canManage || can(user.role, 'performance', 'approve')) && (
          <Card title="Các kỳ đánh giá" flush>
            <DataTable columns={cycleColumns} rows={cycles} rowKey={(r) => r.id} emptyText="Chưa có kỳ đánh giá" />
          </Card>
        )}
      </div>
    </>
  );
}
