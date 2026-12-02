import Link from 'next/link';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ModalForm } from '@/components/ui/ModalForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatDateTime, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { departmentOptions, employeeOptions, positionOptions } from '@/services/lookup.service';
import { getCandidate, getJobPosting, listInterviewsByCandidate } from '@/services/recruitment.service';
import {
  CANDIDATE_SOURCE_LABELS,
  CANDIDATE_STAGE_LABELS,
  GENDER_LABELS,
  INTERVIEW_RESULT_LABELS,
  INTERVIEW_TYPE_LABELS,
} from '@/types';
import { hireFormSections, interviewFormSections } from '../../form-config';
import { StageSelect } from '../../StageSelect';

export default async function CandidateDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('recruitment');
  const { id } = await params;
  const candidate = await findOr404(getCandidate(Number(id)));
  const canManage = can(user.role, 'recruitment', 'manage');
  const isOpen = candidate.stage !== 'hired' && candidate.stage !== 'rejected';
  const [interviews, job, employees, departments, positions] = await Promise.all([
    listInterviewsByCandidate(candidate.id),
    getJobPosting(candidate.job_posting_id),
    canManage ? employeeOptions() : Promise.resolve([]),
    canManage ? departmentOptions() : Promise.resolve([]),
    canManage ? positionOptions() : Promise.resolve([]),
  ]);
  const nextRound = interviews.reduce((max, i) => Math.max(max, i.round), 0) + 1;

  return (
    <>
      <PageHeader
        title={candidate.full_name}
        description={`Ứng tuyển: ${candidate.job_title} (${candidate.job_code})`}
        breadcrumbs={[
          { label: 'Tuyển dụng', href: '/recruitment' },
          { label: 'Ứng viên', href: '/recruitment/candidates' },
          { label: candidate.full_name },
        ]}
        actions={
          <>
            {candidate.hired_employee_id && (
              <LinkButton href={`/employees/${candidate.hired_employee_id}`} variant="success">
                Xem hồ sơ nhân viên
              </LinkButton>
            )}
            {canManage && isOpen && (
              <ModalForm
                triggerLabel="Tuyển ứng viên"
                triggerVariant="success"
                title="Tuyển dụng ứng viên"
                description="Tạo hồ sơ nhân viên (trạng thái thử việc). Phòng ban / chức vụ mặc định lấy theo tin tuyển dụng."
                sections={hireFormSections({ departments, positions })}
                initialValues={{
                  hire_date: todayString(),
                  base_salary: candidate.expected_salary ?? job.salary_min ?? null,
                  probation_days: 60,
                }}
                endpoint={`/api/candidates/${candidate.id}/hire`}
                method="POST"
                redirectTo="/employees/:id"
                submitLabel="Tuyển & tạo hồ sơ nhân viên"
              />
            )}
            {canManage && candidate.stage !== 'hired' && (
              <>
                {candidate.stage !== 'rejected' && (
                  <ActionButton
                    endpoint={`/api/candidates/${candidate.id}/stage`}
                    body={{ stage: 'rejected' }}
                    variant="danger"
                    size="md"
                    confirmTitle="Loại ứng viên"
                    confirmMessage={`Ứng viên “${candidate.full_name}” sẽ được chuyển sang trạng thái bị loại và dừng quy trình tuyển dụng.`}
                    confirmLabel="Loại ứng viên"
                  >
                    Loại
                  </ActionButton>
                )}
                <ActionMenu
                  variant="button"
                  label="Thao tác"
                  items={[
                    { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/recruitment/candidates/${candidate.id}/edit` },
                    { kind: 'separator' },
                    {
                      kind: 'delete',
                      endpoint: `/api/candidates/${candidate.id}`,
                      redirectTo: '/recruitment/candidates',
                      confirmTitle: 'Xóa ứng viên',
                      confirmMessage: `Ứng viên “${candidate.full_name}” cùng lịch phỏng vấn liên quan sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                    },
                  ]}
                />
              </>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card title="Hồ sơ ứng viên">
            <DescriptionList
              items={[
                {
                  label: 'Giai đoạn',
                  value: canManage ? (
                    <StageSelect candidateId={candidate.id} stage={candidate.stage} />
                  ) : (
                    <StatusBadge value={candidate.stage} labels={CANDIDATE_STAGE_LABELS} />
                  ),
                },
                { label: 'Đánh giá', value: candidate.rating ? <span className="text-amber-500">{'★'.repeat(candidate.rating)}</span> : null },
                { label: 'Email', value: candidate.email },
                { label: 'Điện thoại', value: candidate.phone },
                { label: 'Ngày sinh', value: formatDate(candidate.date_of_birth) },
                { label: 'Giới tính', value: candidate.gender ? GENDER_LABELS[candidate.gender] : null },
                { label: 'Kinh nghiệm', value: candidate.years_of_experience !== null ? `${candidate.years_of_experience} năm` : null },
                { label: 'Lương mong muốn', value: formatCurrency(candidate.expected_salary) },
                { label: 'Nguồn', value: CANDIDATE_SOURCE_LABELS[candidate.source] },
                { label: 'Người giới thiệu', value: candidate.referrer_name },
                { label: 'Ngày ứng tuyển', value: formatDate(candidate.applied_at) },
                {
                  label: 'CV',
                  value: candidate.cv_url ? (
                    <a href={candidate.cv_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                      Tải CV
                    </a>
                  ) : null,
                },
                { label: 'Ghi chú', value: candidate.notes, full: true },
              ]}
            />
          </Card>

        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card
            title={`Lịch sử phỏng vấn (${interviews.length})`}
            flush
            actions={
              canManage &&
              isOpen && (
                <ModalForm
                  triggerLabel="+ Đặt lịch phỏng vấn"
                  triggerSize="sm"
                  title={`Đặt lịch phỏng vấn vòng ${nextRound}`}
                  description={candidate.full_name}
                  sections={interviewFormSections(employees)}
                  initialValues={{ round: nextRound, interview_type: 'onsite', duration_minutes: 60 }}
                  extraValues={{ candidate_id: candidate.id }}
                  endpoint="/api/interviews"
                  method="POST"
                  submitLabel="Đặt lịch"
                />
              )
            }
          >
            <DataTable
              rows={interviews}
              rowKey={(r) => r.id}
              emptyText="Chưa có lịch phỏng vấn"
              columns={[
                { key: 'round', header: 'Vòng', align: 'center' },
                { key: 'scheduled_at', header: 'Thời gian', render: (r) => formatDateTime(r.scheduled_at) },
                { key: 'interview_type', header: 'Hình thức', render: (r) => INTERVIEW_TYPE_LABELS[r.interview_type] },
                { key: 'interviewer_name', header: 'Người phỏng vấn' },
                { key: 'score', header: 'Điểm', align: 'right' },
                { key: 'result', header: 'Kết quả', render: (r) => <StatusBadge value={r.result} labels={INTERVIEW_RESULT_LABELS} /> },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (r) => (
                    <Link href={`/recruitment/interviews/${r.id}`} className="text-xs text-brand-700 hover:underline">
                      Chi tiết
                    </Link>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
