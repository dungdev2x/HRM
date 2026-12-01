import Link from 'next/link';
import { ActionButton } from '@/components/ui/ActionButton';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listProbationEmployees, listProbationReviews } from '@/services/probation.service';
import { toOptions } from '@/types';
import { PROBATION_DECISION_LABELS, PROBATION_REVIEW_STATUS_LABELS } from '@/types/onboarding';

export const metadata = { title: 'Đánh giá thử việc' };

const STATUS_TONES = { pending_manager: 'yellow', pending_hr: 'purple', completed: 'green', cancelled: 'gray' } as const;

export default async function ProbationPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('onboarding');
  const sp = await searchParams;
  const canManage = can(user.role, 'onboarding', 'manage');
  const [employees, reviews] = await Promise.all([listProbationEmployees(user), listProbationReviews({ status: sp.status }, user)]);
  const withoutReview = employees.filter((e) => !e.review_id || e.review_status === 'completed');

  return (
    <>
      <PageHeader
        title="Đánh giá thử việc"
        description="Quản lý đánh giá → Nhân sự quyết định: đạt (chuyển chính thức), gia hạn hoặc không đạt"
        actions={
          canManage && (
            <>
              <ActionButton endpoint="/api/probation-reviews/generate" variant="secondary" size="md">
                Tạo phiếu cho NV sắp hết thử việc
              </ActionButton>
              <span data-tour="probation-create">
                <ModalForm
                  triggerLabel="+ Tạo phiếu đánh giá"
                  title="Tạo phiếu đánh giá thử việc"
                  size="md"
                  endpoint="/api/probation-reviews"
                  method="POST"
                  redirectTo="/onboarding/probation/:id"
                  sections={[
                    {
                      fields: [
                        {
                          name: 'employee_id',
                          label: 'Nhân viên thử việc',
                          type: 'select',
                          required: true,
                          colSpan: 2,
                          options: withoutReview.map((e) => ({ value: e.id, label: `${e.full_name} (${e.employee_code})` })),
                        },
                      ],
                    },
                  ]}
                />
              </span>
            </>
          )
        }
      />
      <div className="space-y-6">
        <Card title={`Nhân viên đang thử việc (${employees.length})`} flush>
          <div data-tour="probation-employees">
            <DataTable
              rows={employees}
              rowKey={(e) => e.id}
              emptyText="Không có nhân viên đang thử việc"
              columns={[
                { key: 'full_name', header: 'Nhân viên', render: (e) => `${e.full_name} (${e.employee_code})` },
                { key: 'department_name', header: 'Phòng ban' },
                { key: 'manager_name', header: 'Quản lý' },
                { key: 'hire_date', header: 'Ngày vào', render: (e) => formatDate(e.hire_date) },
                {
                  key: 'probation_end_date',
                  header: 'Hết thử việc',
                  render: (e) =>
                    e.probation_end_date ? (
                      <span>
                        {formatDate(e.probation_end_date)}{' '}
                        {e.days_left !== null && (
                          <Badge tone={Number(e.days_left) < 0 ? 'red' : Number(e.days_left) <= 15 ? 'orange' : 'gray'}>
                            {Number(e.days_left) < 0 ? `quá ${-Number(e.days_left)} ngày` : `còn ${e.days_left} ngày`}
                          </Badge>
                        )}
                      </span>
                    ) : (
                      '—'
                    ),
                },
                {
                  key: 'review',
                  header: 'Phiếu đánh giá',
                  render: (e) =>
                    e.review_id ? (
                      <Link href={`/onboarding/probation/${e.review_id}`} className="text-brand-700 hover:underline">
                        {e.review_status ? PROBATION_REVIEW_STATUS_LABELS[e.review_status] : 'Xem'}
                      </Link>
                    ) : (
                      <span className="text-slate-400">Chưa có</span>
                    ),
                },
              ]}
            />
          </div>
        </Card>

        <Card title="Phiếu đánh giá" flush>
          <FilterBar
            basePath="/onboarding/probation"
            values={sp}
            fields={[{ name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(PROBATION_REVIEW_STATUS_LABELS) }]}
          />
          <DataTable
            rows={reviews}
            rowKey={(r) => r.id}
            emptyText="Chưa có phiếu đánh giá"
            columns={[
              {
                key: 'employee_name',
                header: 'Nhân viên',
                render: (r) => (
                  <Link href={`/onboarding/probation/${r.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span>
                  </Link>
                ),
              },
              { key: 'reviewer_name', header: 'Người đánh giá' },
              { key: 'probation_end_date', header: 'Hết thử việc', render: (r) => formatDate(r.probation_end_date) },
              { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={PROBATION_REVIEW_STATUS_LABELS} tones={STATUS_TONES} /> },
              { key: 'hr_decision', header: 'Kết quả', render: (r) => (r.hr_decision === 'pending' ? '—' : PROBATION_DECISION_LABELS[r.hr_decision]) },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
