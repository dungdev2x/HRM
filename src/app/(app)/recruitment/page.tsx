import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { departmentOptions } from '@/services/lookup.service';
import { getRecruitmentStats, listJobPostings } from '@/services/recruitment.service';
import { EMPLOYMENT_TYPE_LABELS, JOB_POSTING_STATUS_LABELS, toOptions, type JobPostingWithStats } from '@/types';

export const metadata = { title: 'Tuyển dụng' };

function salaryRange(min: number | null, max: number | null): string {
  if (min === null && max === null) return 'Thỏa thuận';
  if (min !== null && max !== null) return `${formatCurrency(min)} - ${formatCurrency(max)}`;
  return min !== null ? `Từ ${formatCurrency(min)}` : `Đến ${formatCurrency(max)}`;
}

export default async function RecruitmentPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('recruitment');
  const sp = await searchParams;
  const [rows, stats, departments] = await Promise.all([
    listJobPostings({ search: sp.search, status: sp.status, department_id: sp.department_id }),
    getRecruitmentStats(),
    departmentOptions(),
  ]);
  const canManage = can(user.role, 'recruitment', 'manage');

  const columns: Column<JobPostingWithStats>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      key: 'title',
      header: 'Vị trí',
      render: (r) => (
        <div>
          <Link href={`/recruitment/jobs/${r.id}`} className="font-medium text-brand-700 hover:underline">
            {r.title}
          </Link>
          <p className="text-xs text-slate-500">{EMPLOYMENT_TYPE_LABELS[r.employment_type]}</p>
        </div>
      ),
    },
    { key: 'department_name', header: 'Phòng ban' },
    { key: 'salary', header: 'Mức lương', render: (r) => salaryRange(r.salary_min, r.salary_max) },
    { key: 'quantity', header: 'Tuyển / Cần', align: 'center', render: (r) => `${r.hired_count} / ${r.quantity}` },
    { key: 'candidate_count', header: 'Ứng viên', align: 'right' },
    { key: 'deadline', header: 'Hạn nộp', render: (r) => formatDate(r.deadline) },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={JOB_POSTING_STATUS_LABELS} /> },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/recruitment/jobs/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/job-postings/${r.id}`,
              confirmTitle: 'Xóa tin tuyển dụng',
              confirmMessage: `Tin tuyển dụng “${r.title}” cùng danh sách ứng viên liên quan sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Tuyển dụng"
        description="Quản lý tin tuyển dụng, ứng viên và lịch phỏng vấn"
        actions={canManage && <LinkButton href="/recruitment/jobs/new">+ Tạo tin tuyển dụng</LinkButton>}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Tin đang tuyển" value={stats.open_jobs} tone="brand" />
        <StatCard label="Tổng ứng viên" value={stats.total_candidates} href="/recruitment/candidates" tone="purple" />
        <StatCard label="Đang phỏng vấn" value={stats.stage_counts.interview} tone="yellow" />
        <StatCard label="Lịch PV sắp tới" value={stats.upcoming_interviews} href="/recruitment/interviews" tone="green" />
      </div>
      <Card flush>
        <FilterBar
          basePath="/recruitment"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã hoặc tiêu đề' },
            { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(JOB_POSTING_STATUS_LABELS) },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
          ]}
        />
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} emptyText="Chưa có tin tuyển dụng" />
      </Card>
    </>
  );
}
