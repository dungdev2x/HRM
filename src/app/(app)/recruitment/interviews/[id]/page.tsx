import { redirect } from 'next/navigation';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import { getInterview } from '@/services/recruitment.service';
import { INTERVIEW_RESULT_LABELS, INTERVIEW_TYPE_LABELS } from '@/types';
import { interviewFormSections, interviewResultFormSections } from '../../form-config';

export const metadata = { title: 'Chi tiết phỏng vấn' };

export default async function InterviewDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('recruitment');
  const { id } = await params;
  const interview = await findOr404(getInterview(Number(id)));
  const canManage = can(user.role, 'recruitment', 'manage');
  const isInterviewer = user.employee_id !== null && interview.interviewer_id === user.employee_id;
  if (!canManage && !isInterviewer) redirect('/forbidden');
  const employees = canManage ? await employeeOptions() : [];

  return (
    <>
      <PageHeader
        title={`Phỏng vấn vòng ${interview.round}: ${interview.candidate_name}`}
        description={interview.job_title}
        breadcrumbs={[
          { label: 'Lịch phỏng vấn', href: '/recruitment/interviews' },
          { label: interview.candidate_name, href: `/recruitment/candidates/${interview.candidate_id}` },
          { label: `Vòng ${interview.round}` },
        ]}
        actions={
          canManage && (
            <ActionMenu
              variant="button"
              label="Thao tác"
              items={[
                {
                  kind: 'modal',
                  label: 'Sửa lịch phỏng vấn',
                  icon: 'edit',
                  form: {
                    title: 'Sửa lịch phỏng vấn',
                    description: `${interview.candidate_name} · vòng ${interview.round}`,
                    sections: interviewFormSections(employees),
                    initialValues: interview as unknown as Record<string, unknown>,
                    extraValues: { candidate_id: interview.candidate_id },
                    endpoint: `/api/interviews/${interview.id}`,
                    method: 'PUT',
                    submitLabel: 'Cập nhật lịch',
                  },
                },
                { kind: 'separator' },
                {
                  kind: 'delete',
                  endpoint: `/api/interviews/${interview.id}`,
                  redirectTo: `/recruitment/candidates/${interview.candidate_id}`,
                  confirmTitle: 'Xóa lịch phỏng vấn',
                  confirmMessage: `Lịch phỏng vấn vòng ${interview.round} của ứng viên “${interview.candidate_name}” cùng kết quả đã ghi nhận sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                },
              ]}
            />
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card title="Thông tin buổi phỏng vấn">
            <DescriptionList
              items={[
                { label: 'Thời gian', value: formatDateTime(interview.scheduled_at) },
                { label: 'Thời lượng', value: `${interview.duration_minutes} phút` },
                { label: 'Hình thức', value: INTERVIEW_TYPE_LABELS[interview.interview_type] },
                { label: 'Địa điểm / Link', value: interview.location },
                { label: 'Người phỏng vấn', value: interview.interviewer_name },
                { label: 'Kết quả', value: <StatusBadge value={interview.result} labels={INTERVIEW_RESULT_LABELS} /> },
                { label: 'Điểm', value: interview.score },
                { label: 'Nhận xét', value: interview.feedback, full: true },
              ]}
            />
          </Card>
        </div>
        <Card title="Ghi nhận kết quả">
          <EntityForm
            sections={interviewResultFormSections()}
            initialValues={interview as unknown as Record<string, unknown>}
            endpoint={`/api/interviews/${interview.id}/result`}
            method="POST"
            submitLabel="Lưu kết quả"
          />
        </Card>
      </div>
    </>
  );
}
