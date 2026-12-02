import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { departmentOptions, positionOptions } from '@/services/lookup.service';
import { getJobPosting, listCandidatesByJob } from '@/services/recruitment.service';
import { CANDIDATE_SOURCE_LABELS, EMPLOYMENT_TYPE_LABELS, JOB_POSTING_STATUS_LABELS } from '@/types';
import { hireFormSections } from '../../form-config';
import { KanbanBoard } from './KanbanBoard';

export default async function JobPostingDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('recruitment');
  const { id } = await params;
  const job = await findOr404(getJobPosting(Number(id)));
  const [candidates, departments, positions] = await Promise.all([
    listCandidatesByJob(job.id),
    departmentOptions(),
    positionOptions(),
  ]);
  const canManage = can(user.role, 'recruitment', 'manage');

  return (
    <>
      <PageHeader
        title={job.title}
        description={`Mã tin: ${job.code}`}
        breadcrumbs={[{ label: 'Tuyển dụng', href: '/recruitment' }, { label: job.code }]}
        actions={
          canManage && (
            <>
              <LinkButton href={`/recruitment/candidates/new?job_posting_id=${job.id}`}>+ Thêm ứng viên</LinkButton>
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/recruitment/jobs/${job.id}/edit` },
                  { kind: 'separator' },
                  {
                    kind: 'delete',
                    endpoint: `/api/job-postings/${job.id}`,
                    redirectTo: '/recruitment',
                    confirmTitle: 'Xóa tin tuyển dụng',
                    confirmMessage: `Tin tuyển dụng “${job.title}” cùng danh sách ứng viên liên quan sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                  },
                ]}
              />
            </>
          )
        }
      />

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card title="Thông tin tin tuyển dụng" className="lg:col-span-1">
          <DescriptionList
            items={[
              { label: 'Trạng thái', value: <StatusBadge value={job.status} labels={JOB_POSTING_STATUS_LABELS} /> },
              { label: 'Loại hình', value: EMPLOYMENT_TYPE_LABELS[job.employment_type] },
              { label: 'Phòng ban', value: job.department_name },
              { label: 'Chức vụ', value: job.position_name },
              { label: 'Số lượng', value: `${job.hired_count} / ${job.quantity} đã tuyển` },
              { label: 'Ứng viên', value: job.candidate_count },
              { label: 'Lương từ', value: job.salary_min !== null ? formatCurrency(job.salary_min) : 'Thỏa thuận' },
              { label: 'Lương đến', value: job.salary_max !== null ? formatCurrency(job.salary_max) : 'Thỏa thuận' },
              { label: 'Ngày mở', value: formatDate(job.open_date) },
              { label: 'Hạn nộp', value: formatDate(job.deadline) },
              { label: 'Nơi làm việc', value: job.location, full: true },
            ]}
          />
        </Card>
        <Card title="Mô tả" className="lg:col-span-2">
          <DescriptionList
            columns={2}
            items={[
              { label: 'Mô tả công việc', value: job.description, full: true },
              { label: 'Yêu cầu', value: job.requirements, full: true },
              { label: 'Quyền lợi', value: job.benefits, full: true },
            ]}
          />
        </Card>
      </div>

      <KanbanBoard
        candidates={candidates.map((c) => ({
          id: c.id,
          full_name: c.full_name,
          stage: c.stage,
          rating: c.rating,
          source_label: CANDIDATE_SOURCE_LABELS[c.source],
          applied_at: c.applied_at,
          interview_count: Number(c.interview_count),
          expected_salary: c.expected_salary,
        }))}
        canManage={canManage}
        hireSections={hireFormSections({ departments, positions })}
        defaultSalary={job.salary_min}
        today={todayString()}
      />
    </>
  );
}
