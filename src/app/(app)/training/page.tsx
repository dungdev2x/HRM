import { ExportButtons } from '@/components/ui/ExportButtons';
import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listCourses, listEnrollmentsByEmployee } from '@/services/training.service';
import {
  COURSE_STATUS_LABELS,
  COURSE_TYPE_LABELS,
  ENROLLMENT_STATUS_LABELS,
  toOptions,
  type TrainingCourseWithStats,
} from '@/types';

export const metadata = { title: 'Đào tạo' };

export default async function TrainingPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('training');
  const sp = await searchParams;
  const canManage = can(user.role, 'training', 'manage');
  const [courses, mine] = await Promise.all([
    listCourses({ search: sp.search, status: sp.status, course_type: sp.course_type }),
    user.employee_id ? listEnrollmentsByEmployee(user.employee_id) : Promise.resolve([]),
  ]);

  const columns: Column<TrainingCourseWithStats>[] = [
    { key: 'code', header: 'Mã', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      key: 'title',
      header: 'Khóa học',
      render: (r) => (
        <div>
          <Link href={`/training/${r.id}`} className="font-medium text-brand-700 hover:underline">
            {r.title}
          </Link>{' '}
          {r.is_mandatory && <Badge tone="red">Bắt buộc</Badge>}
          <p className="text-xs text-slate-500">
            {COURSE_TYPE_LABELS[r.course_type]}
            {r.trainer ? ` · ${r.trainer}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'period', header: 'Thời gian', render: (r) => `${formatDate(r.start_date)} - ${formatDate(r.end_date)}` },
    { key: 'duration_hours', header: 'Số giờ', align: 'right', render: (r) => formatNumber(r.duration_hours) },
    {
      key: 'enrolled',
      header: 'Học viên',
      align: 'center',
      render: (r) => `${r.enrolled_count}${r.capacity ? ` / ${r.capacity}` : ''}`,
    },
    { key: 'completed_count', header: 'Hoàn thành', align: 'right' },
    ...(canManage ? [{ key: 'total_cost', header: 'Chi phí', align: 'right', render: (r) => formatCurrency(r.total_cost) } satisfies Column<TrainingCourseWithStats>] : []),
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={COURSE_STATUS_LABELS} /> },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/training/${r.id}/edit` },
            { kind: 'separator' },
            {
              kind: 'delete',
              endpoint: `/api/training-courses/${r.id}`,
              confirmTitle: 'Xóa khóa đào tạo',
              confirmMessage: `Khóa đào tạo “${r.title}” cùng danh sách học viên đã đăng ký sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Đào tạo"
        description="Kế hoạch đào tạo và phát triển nhân viên"
        actions={
          <>
            <ExportButtons endpoint="/api/exports/training_enrollments" params={sp} />
            {canManage && <LinkButton href="/training/new">+ Thêm khóa học</LinkButton>}
          </>
        }
      />
      <div className="space-y-6">
        {user.employee_id && (
          <Card title={`Khóa học của tôi (${mine.length})`} flush>
            <DataTable
              rows={mine}
              rowKey={(r) => r.id}
              emptyText="Bạn chưa đăng ký khóa học nào"
              columns={[
                {
                  key: 'course_title',
                  header: 'Khóa học',
                  render: (r) => (
                    <Link href={`/training/${r.course_id}`} className="font-medium text-brand-700 hover:underline">
                      {r.course_title}
                    </Link>
                  ),
                },
                { key: 'course_code', header: 'Mã' },
                { key: 'score', header: 'Điểm', align: 'right', render: (r) => formatNumber(r.score) },
                {
                  key: 'certificate_url',
                  header: 'Chứng chỉ',
                  render: (r) =>
                    r.certificate_url ? (
                      <a href={r.certificate_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                        Xem
                      </a>
                    ) : (
                      '—'
                    ),
                },
                {
                  key: 'status',
                  header: 'Trạng thái',
                  render: (r) => <StatusBadge value={r.status} labels={ENROLLMENT_STATUS_LABELS} tones={{ registered: 'blue', attending: 'purple' }} />,
                },
              ]}
            />
          </Card>
        )}
        <Card title="Danh sách khóa học" flush>
          <FilterBar
            basePath="/training"
            values={sp}
            fields={[
              { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Mã, tên khóa, giảng viên' },
              { name: 'course_type', label: 'Hình thức', type: 'select', options: toOptions(COURSE_TYPE_LABELS) },
              { name: 'status', label: 'Trạng thái', type: 'select', options: toOptions(COURSE_STATUS_LABELS) },
            ]}
          />
          <DataTable columns={columns} rows={courses} rowKey={(r) => r.id} emptyText="Chưa có khóa đào tạo" />
        </Card>
      </div>
    </>
  );
}
