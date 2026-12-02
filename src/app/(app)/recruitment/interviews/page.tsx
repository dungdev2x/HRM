import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { can } from '@/lib/permissions';
import { listInterviews } from '@/services/recruitment.service';
import { INTERVIEW_RESULT_LABELS, INTERVIEW_TYPE_LABELS, toOptions } from '@/types';

export const metadata = { title: 'Lịch phỏng vấn' };

export default async function InterviewsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('recruitment');
  const sp = await searchParams;
  const canManage = can(user.role, 'recruitment', 'manage');
  // Mac dinh: lich tu hom nay tro di
  const from = sp.from ?? (sp.to || sp.result ? undefined : todayString());
  const result = await listInterviews({
    from,
    to: sp.to,
    result: sp.result,
    // Quan ly (khong phai HR) chi thay cac buoi minh phong van
    interviewer_id: canManage ? undefined : (user.employee_id ?? -1),
    page: spNumber(sp.page, 1),
    pageSize: parsePageSize(sp.per_page),
  });

  return (
    <>
      <PageHeader
        title="Lịch phỏng vấn"
        description={canManage ? 'Toàn bộ lịch phỏng vấn' : 'Các buổi phỏng vấn bạn được phân công'}
        actions={<ExportButtons endpoint="/api/exports/interviews" params={sp} />}
      />
      <Card flush>
        <FilterBar
          basePath="/recruitment/interviews"
          values={{ ...sp, from }}
          fields={[
            { name: 'from', label: 'Từ ngày', type: 'date' },
            { name: 'to', label: 'Đến ngày', type: 'date' },
            { name: 'result', label: 'Kết quả', type: 'select', options: toOptions(INTERVIEW_RESULT_LABELS) },
          ]}
        />
        <DataTable paginate={false}
          rows={result.items}
          rowKey={(r) => r.id}
          emptyText="Không có lịch phỏng vấn"
          columns={[
            { key: 'scheduled_at', header: 'Thời gian', render: (r) => formatDateTime(r.scheduled_at) },
            {
              key: 'candidate_name',
              header: 'Ứng viên',
              render: (r) => (
                <Link href={`/recruitment/candidates/${r.candidate_id}`} className="font-medium text-brand-700 hover:underline">
                  {r.candidate_name}
                </Link>
              ),
            },
            { key: 'job_title', header: 'Vị trí' },
            { key: 'round', header: 'Vòng', align: 'center' },
            { key: 'interview_type', header: 'Hình thức', render: (r) => INTERVIEW_TYPE_LABELS[r.interview_type] },
            { key: 'location', header: 'Địa điểm' },
            { key: 'interviewer_name', header: 'Người phỏng vấn' },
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
        <Pagination page={result.page} totalPages={result.totalPages} total={result.total} basePath="/recruitment/interviews" searchParams={sp} />
      </Card>
    </>
  );
}
