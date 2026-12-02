import { ActionButton } from '@/components/ui/ActionButton';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { averageScore, getProbationReview, reviewPermissions } from '@/services/probation.service';
import { toOptions } from '@/types';
import {
  PROBATION_CRITERIA,
  PROBATION_DECISION_LABELS,
  PROBATION_RECOMMENDATION_LABELS,
  PROBATION_REVIEW_STATUS_LABELS,
} from '@/types/onboarding';

export const metadata = { title: 'Phiếu đánh giá thử việc' };

const SCORE_OPTIONS = [
  { value: 5, label: '5 - Xuất sắc' },
  { value: 4, label: '4 - Tốt' },
  { value: 3, label: '3 - Đạt' },
  { value: 2, label: '2 - Cần cải thiện' },
  { value: 1, label: '1 - Không đạt' },
];

export default async function ProbationReviewPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('onboarding');
  const { id } = await params;
  const r = await findOr404(getProbationReview(Number(id), user));
  const perms = reviewPermissions(r, user);
  const canManage = can(user.role, 'onboarding', 'manage');
  const avg = averageScore(r.criteria_scores);
  const scoreInitial = Object.fromEntries(PROBATION_CRITERIA.map((c) => [`score_${c.key}`, r.criteria_scores?.[c.key] ?? null]));

  return (
    <>
      <PageHeader
        title={`Đánh giá thử việc: ${r.employee_name}`}
        description={`${r.employee_code}${r.position_name ? ` · ${r.position_name}` : ''}${r.department_name ? ` · ${r.department_name}` : ''}`}
        breadcrumbs={[{ label: 'Đánh giá thử việc', href: '/onboarding/probation' }, { label: r.employee_name }]}
        actions={
          <>
            <StatusBadge value={r.status} labels={PROBATION_REVIEW_STATUS_LABELS} tones={{ pending_manager: 'yellow', pending_hr: 'purple', completed: 'green' }} />
            {perms.canCancel && (
              <ActionButton endpoint={`/api/probation-reviews/${r.id}/cancel`} variant="ghost" size="md" confirmTitle="Hủy phiếu đánh giá thử việc" confirmMessage="Phiếu đánh giá sẽ bị hủy và không thể tiếp tục quy trình đánh giá. Thao tác này không thể hoàn tác." confirmLabel="Hủy phiếu" tone="danger">
                Hủy phiếu
              </ActionButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card title="Thông tin">
            <DescriptionList
              columns={2}
              items={[
                { label: 'Ngày vào làm', value: formatDate(r.hire_date) },
                { label: 'Hết thử việc', value: formatDate(r.probation_end_date) },
                { label: 'Người đánh giá', value: r.reviewer_name ?? 'Nhân sự' },
                { label: 'Gửi đánh giá lúc', value: formatDateTime(r.manager_submitted_at) },
              ]}
            />
          </Card>
          {r.status === 'completed' && (
            <Card title="Kết quả">
              <div className="space-y-3 text-sm">
                <Badge tone={r.hr_decision === 'pass' ? 'green' : r.hr_decision === 'fail' ? 'red' : 'orange'}>{PROBATION_DECISION_LABELS[r.hr_decision]}</Badge>
                {r.hr_decision === 'extend' && r.extend_until && <p>Gia hạn thử việc đến {formatDate(r.extend_until)}</p>}
                {r.hr_note && <p className="text-slate-600">{r.hr_note}</p>}
                <p className="text-xs text-slate-500">
                  {r.decider_name} · {formatDateTime(r.decided_at)}
                </p>
                {canManage && r.hr_decision === 'pass' && (
                  <LinkButton href={`/contracts/new?employee_id=${r.employee_id}`} variant="primary" size="sm">
                    Tạo hợp đồng chính thức
                  </LinkButton>
                )}
                {canManage && r.hr_decision === 'fail' && (
                  <LinkButton href="/onboarding" variant="secondary" size="sm">
                    Tạo danh sách công việc nghỉ việc
                  </LinkButton>
                )}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Đánh giá của quản lý">
            {perms.canManagerReview ? (
              <div data-tour="probation-manager-form">
                <EntityForm
                  endpoint={`/api/probation-reviews/${r.id}/manager`}
                  method="POST"
                  submitLabel="Gửi đánh giá cho Nhân sự"
                  initialValues={{ ...scoreInitial, strengths: r.strengths, improvements: r.improvements, recommendation: r.recommendation ?? 'pass', extend_until: r.extend_until }}
                  sections={[
                    {
                      title: 'Chấm điểm (1 - 5)',
                      fields: PROBATION_CRITERIA.map((c) => ({ name: `score_${c.key}`, label: c.label, type: 'select' as const, required: true, options: SCORE_OPTIONS })),
                    },
                    {
                      title: 'Nhận xét & đề xuất',
                      fields: [
                        { name: 'strengths', label: 'Điểm mạnh', type: 'textarea', rows: 3 },
                        { name: 'improvements', label: 'Cần cải thiện', type: 'textarea', rows: 3 },
                        { name: 'recommendation', label: 'Đề xuất', type: 'select', required: true, options: toOptions(PROBATION_RECOMMENDATION_LABELS) },
                        { name: 'extend_until', label: 'Gia hạn đến (nếu đề xuất gia hạn)', type: 'date' },
                      ],
                    },
                  ]}
                />
              </div>
            ) : r.manager_submitted_at ? (
              <div className="space-y-4 text-sm">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {PROBATION_CRITERIA.map((c) => (
                      <tr key={c.key}>
                        <td className="py-1.5 text-slate-600">{c.label}</td>
                        <td className="py-1.5 text-right font-medium">{r.criteria_scores?.[c.key] ?? '—'}/5</td>
                      </tr>
                    ))}
                    <tr>
                      <td className="py-1.5 font-semibold">Điểm trung bình</td>
                      <td className="py-1.5 text-right font-semibold">{avg ?? '—'}/5</td>
                    </tr>
                  </tbody>
                </table>
                <DescriptionList
                  items={[
                    { label: 'Điểm mạnh', value: r.strengths, full: true },
                    { label: 'Cần cải thiện', value: r.improvements, full: true },
                    {
                      label: 'Đề xuất',
                      value: r.recommendation
                        ? `${PROBATION_RECOMMENDATION_LABELS[r.recommendation]}${r.recommendation === 'extend' && r.extend_until ? ` (đến ${formatDate(r.extend_until)})` : ''}`
                        : null,
                      full: true,
                    },
                  ]}
                />
              </div>
            ) : (
              <p className="text-sm text-slate-500">Đang chờ {r.reviewer_name ?? 'quản lý'} đánh giá.</p>
            )}
          </Card>

          {perms.canDecide && (
            <Card title="Quyết định của Nhân sự">
              <div data-tour="probation-hr-form">
                <EntityForm
                  endpoint={`/api/probation-reviews/${r.id}/decide`}
                  method="POST"
                  submitLabel="Chốt kết quả thử việc"
                  initialValues={{ hr_decision: r.recommendation ?? 'pass', extend_until: r.extend_until }}
                  sections={[
                    {
                      fields: [
                        { name: 'hr_decision', label: 'Quyết định', type: 'select', required: true, options: toOptions(PROBATION_RECOMMENDATION_LABELS) },
                        { name: 'extend_until', label: 'Gia hạn đến', type: 'date', helpText: 'Bắt buộc khi gia hạn' },
                        { name: 'hr_note', label: 'Ghi chú', type: 'textarea', rows: 2 },
                      ],
                    },
                  ]}
                />
                <p className="mt-3 text-xs text-slate-500">
                  Đạt: nhân viên chuyển sang “Đang làm việc” (nên tạo hợp đồng chính thức). Gia hạn: cập nhật ngày kết thúc thử việc. Không đạt: ghi
                  nhận vào hồ sơ, sau đó tạo danh sách công việc nghỉ việc.
                </p>
                {r.status === 'pending_manager' && <p className="mt-1 text-xs text-amber-600">Quản lý chưa gửi đánh giá; Nhân sự vẫn có thể quyết định trực tiếp.</p>}
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
