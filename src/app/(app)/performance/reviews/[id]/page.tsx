import { redirect } from 'next/navigation';
import { ActionButton } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList, ProgressBar } from '@/components/ui/misc';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import {
  computeFinalScore,
  getReview,
  getReviewPermissions,
  listGoalsOfEmployee,
  MANAGER_SCORE_WEIGHT,
  scoreToRating,
  SELF_SCORE_WEIGHT,
  weightedGoalAchievement,
} from '@/services/performance.service';
import { GOAL_STATUS_LABELS, PERFORMANCE_RATING_LABELS, REVIEW_STATUS_LABELS } from '@/types';
import { managerReviewFormSections, selfAssessmentFormSections } from '../../form-config';

export const metadata = { title: 'Phiếu đánh giá' };

export default async function ReviewDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('performance');
  const { id } = await params;
  const review = await findOr404(getReview(Number(id)));
  const perms = await getReviewPermissions(user, review);
  if (!perms.canView) redirect('/forbidden');
  const [goals, employees] = await Promise.all([
    listGoalsOfEmployee(review.review_cycle_id, review.employee_id),
    perms.canAssignReviewer ? employeeOptions() : Promise.resolve([]),
  ]);
  const achievement = weightedGoalAchievement(goals);
  const preview = review.manager_score !== null ? computeFinalScore(review.self_score, Number(review.manager_score)) : null;
  const totalWeight = goals.filter((g) => g.status !== 'cancelled').reduce((s, g) => s + Number(g.weight), 0);

  return (
    <>
      <PageHeader
        title={`Phiếu đánh giá: ${review.employee_name}`}
        description={`${review.cycle_name} · ${review.employee_code}${review.department_name ? ` · ${review.department_name}` : ''}`}
        breadcrumbs={[
          { label: 'Đánh giá hiệu suất', href: '/performance' },
          { label: review.cycle_name, href: `/performance/cycles/${review.review_cycle_id}` },
          { label: review.employee_name },
        ]}
        actions={
          <>
            {perms.canAssignReviewer && (
              <ModalForm
                triggerLabel="Phân công người đánh giá"
                triggerVariant="secondary"
                title="Phân công người đánh giá"
                description={review.employee_name}
                size="md"
                sections={[{ fields: [{ name: 'reviewer_id', label: 'Người đánh giá', type: 'select', options: employees, colSpan: 2 }] }]}
                initialValues={{ reviewer_id: review.reviewer_id }}
                endpoint={`/api/performance-reviews/${review.id}`}
                method="PUT"
                submitLabel="Cập nhật"
              />
            )}
            {perms.canFinalize && (
            <ActionButton
              endpoint={`/api/performance-reviews/${review.id}/finalize`}
              variant="success"
              size="md"
              confirmMessage={`Chốt kết quả: ${formatNumber(preview)} điểm - xếp loại ${preview !== null ? scoreToRating(preview) : ''}?`}
            >
              Chốt kết quả
            </ActionButton>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card title="Tổng quan">
            <DescriptionList
              items={[
                { label: 'Trạng thái', value: <StatusBadge value={review.status} labels={REVIEW_STATUS_LABELS} tones={{ self_assessed: 'blue', manager_reviewed: 'purple' }} /> },
                { label: 'Người đánh giá', value: review.reviewer_name },
                { label: `Tự đánh giá (${SELF_SCORE_WEIGHT * 100}%)`, value: formatNumber(review.self_score) },
                { label: `Quản lý (${MANAGER_SCORE_WEIGHT * 100}%)`, value: formatNumber(review.manager_score) },
                {
                  label: 'Điểm tổng kết',
                  value: review.final_score !== null ? <strong>{formatNumber(review.final_score)}</strong> : preview !== null ? `${formatNumber(preview)} (dự kiến)` : null,
                },
                { label: 'Xếp loại', value: review.rating ? PERFORMANCE_RATING_LABELS[review.rating] : null },
                { label: 'Hoàn thành KPI', value: achievement !== null ? `${formatNumber(achievement)}%` : null },
                { label: 'Ngày hoàn thành', value: formatDateTime(review.completed_at) },
              ]}
            />
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card title={`Mục tiêu trong kỳ (${goals.length})`} flush>
            <DataTable
              rows={goals}
              rowKey={(g) => g.id}
              emptyText="Chưa có mục tiêu nào được giao"
              columns={[
                { key: 'title', header: 'Mục tiêu' },
                { key: 'weight', header: 'Trọng số', align: 'right', render: (g) => `${formatNumber(g.weight)}%` },
                {
                  key: 'target',
                  header: 'Chỉ tiêu / Thực đạt',
                  align: 'right',
                  render: (g) => `${formatNumber(g.target_value)} / ${formatNumber(g.actual_value)}${g.unit ? ` ${g.unit}` : ''}`,
                },
                { key: 'progress', header: 'Tiến độ', render: (g) => <ProgressBar value={g.progress} tone={g.progress >= 100 ? 'green' : 'brand'} /> },
                { key: 'due_date', header: 'Hạn', render: (g) => formatDate(g.due_date) },
                { key: 'status', header: 'Trạng thái', render: (g) => <StatusBadge value={g.status} labels={GOAL_STATUS_LABELS} tones={{ not_started: 'gray' }} /> },
              ]}
            />
            {goals.length > 0 && (
              <p className="border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
                Tổng trọng số: <strong>{formatNumber(totalWeight)}%</strong> · Mức hoàn thành có trọng số:{' '}
                <strong>{achievement !== null ? `${formatNumber(achievement)}%` : '—'}</strong>
              </p>
            )}
          </Card>

          <Card title="Tự đánh giá của nhân viên">
            {perms.canSelfAssess ? (
              <EntityForm
                sections={selfAssessmentFormSections()}
                initialValues={review as unknown as Record<string, unknown>}
                endpoint={`/api/performance-reviews/${review.id}/self`}
                method="POST"
                submitLabel="Gửi tự đánh giá"
              />
            ) : (
              <DescriptionList
                items={[
                  { label: 'Điểm tự đánh giá', value: formatNumber(review.self_score) },
                  { label: 'Tự nhận xét', value: review.employee_comment, full: true },
                ]}
              />
            )}
          </Card>

          <Card title="Đánh giá của quản lý">
            {perms.canManagerReview ? (
              <EntityForm
                sections={managerReviewFormSections()}
                initialValues={review as unknown as Record<string, unknown>}
                endpoint={`/api/performance-reviews/${review.id}/manager`}
                method="POST"
                submitLabel="Lưu đánh giá"
              />
            ) : (
              <DescriptionList
                items={[
                  { label: 'Điểm quản lý', value: formatNumber(review.manager_score) },
                  { label: 'Điểm mạnh', value: review.strengths, full: true },
                  { label: 'Cần cải thiện', value: review.improvements, full: true },
                  { label: 'Nhận xét chung', value: review.manager_comment, full: true },
                ]}
              />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
