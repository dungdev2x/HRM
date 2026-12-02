import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { jobPostingOptions, listCandidates } from '@/services/recruitment.service';
import {
  CANDIDATE_SOURCE_LABELS,
  CANDIDATE_STAGE_LABELS,
  toOptions,
  type CandidateWithJob,
} from '@/types';
import { StageSelect } from '../StageSelect';

export const metadata = { title: 'Ứng viên' };

export default async function CandidatesPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('recruitment');
  const sp = await searchParams;
  const canManage = can(user.role, 'recruitment', 'manage');
  const [result, jobs] = await Promise.all([
    listCandidates({
      search: sp.search,
      job_posting_id: sp.job_posting_id,
      stage: sp.stage,
      source: sp.source,
      page: spNumber(sp.page, 1),
      pageSize: parsePageSize(sp.per_page),
    }),
    jobPostingOptions(),
  ]);

  const columns: Column<CandidateWithJob>[] = [
    {
      key: 'full_name',
      header: 'Ứng viên',
      render: (r) => (
        <div>
          <Link href={`/recruitment/candidates/${r.id}`} className="font-medium text-brand-700 hover:underline">
            {r.full_name}
          </Link>
          <p className="text-xs text-slate-500">{[r.email, r.phone].filter(Boolean).join(' · ') || '—'}</p>
        </div>
      ),
    },
    {
      key: 'job_title',
      header: 'Vị trí',
      render: (r) => (
        <Link href={`/recruitment/jobs/${r.job_posting_id}`} className="hover:underline">
          {r.job_title}
        </Link>
      ),
    },
    { key: 'source', header: 'Nguồn', render: (r) => CANDIDATE_SOURCE_LABELS[r.source] },
    { key: 'years_of_experience', header: 'Kinh nghiệm', align: 'right', render: (r) => (r.years_of_experience !== null ? `${r.years_of_experience} năm` : '—') },
    { key: 'expected_salary', header: 'Lương mong muốn', align: 'right', render: (r) => formatCurrency(r.expected_salary) },
    { key: 'rating', header: 'Đánh giá', render: (r) => (r.rating ? <span className="text-amber-500">{'★'.repeat(r.rating)}</span> : '—') },
    { key: 'applied_at', header: 'Ngày nộp', render: (r) => formatDate(r.applied_at) },
    {
      key: 'stage',
      header: 'Giai đoạn',
      render: (r) => (canManage ? <StageSelect candidateId={r.id} stage={r.stage} /> : <StatusBadge value={r.stage} labels={CANDIDATE_STAGE_LABELS} />),
    },
  ];

  return (
    <>
      <PageHeader
        title="Ứng viên"
        description="Danh sách hồ sơ ứng tuyển"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/candidates" params={sp} />
            {canManage && <LinkButton href="/recruitment/candidates/new">+ Thêm ứng viên</LinkButton>}
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/recruitment/candidates"
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên, email, số điện thoại' },
            { name: 'job_posting_id', label: 'Vị trí', type: 'select', options: jobs },
            { name: 'stage', label: 'Giai đoạn', type: 'select', options: toOptions(CANDIDATE_STAGE_LABELS) },
            { name: 'source', label: 'Nguồn', type: 'select', options: toOptions(CANDIDATE_SOURCE_LABELS) },
          ]}
        />
        <DataTable paginate={false} columns={columns} rows={result.items} rowKey={(r) => r.id} emptyText="Chưa có ứng viên" />
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/recruitment/candidates" searchParams={sp} />
      </Card>
    </>
  );
}
