import Link from 'next/link';
import { ActionButton, DeleteButton } from '@/components/ui/ActionButton';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';
import { getCourse, listEnrollmentsByCourse } from '@/services/training.service';
import { COURSE_STATUS_LABELS, COURSE_TYPE_LABELS, ENROLLMENT_STATUS_LABELS } from '@/types';
import { feedbackFormSections } from '../form-config';

const ENROLLMENT_TONES = { registered: 'blue', attending: 'purple' } as const;

export default async function CourseDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('training');
  const { id } = await params;
  const course = await findOr404(getCourse(Number(id)));
  const canManage = can(user.role, 'training', 'manage');
  const enrollments = await listEnrollmentsByCourse(course.id);
  const mine = enrollments.find((e) => e.employee_id === user.employee_id && e.status !== 'cancelled') ?? null;
  const enrolledIds = new Set(enrollments.filter((e) => e.status !== 'cancelled').map((e) => e.employee_id));
  const employees = canManage ? (await employeeOptions()).filter((o) => !enrolledIds.has(Number(o.value))) : [];
  const full = course.capacity !== null && course.enrolled_count >= course.capacity;
  const canSelfRegister = !!user.employee_id && !mine && course.status === 'planned' && !full;

  return (
    <>
      <PageHeader
        title={course.title}
        description={`Mã: ${course.code}`}
        breadcrumbs={[{ label: 'Đào tạo', href: '/training' }, { label: course.code }]}
        actions={
          <>
            {canSelfRegister && (
              <ActionButton
                endpoint={`/api/training-courses/${course.id}/register`}
                variant="primary"
                size="md"
                confirmMessage="Đăng ký tham gia khóa học này?"
              >
                Đăng ký tham gia
              </ActionButton>
            )}
            {mine && course.status === 'planned' && !canManage && (
              <ActionButton
                endpoint={`/api/training-enrollments/${mine.id}`}
                method="DELETE"
                variant="danger"
                size="md"
                confirmMessage="Hủy đăng ký khóa học?"
              >
                Hủy đăng ký
              </ActionButton>
            )}
            {canManage && (
              <>
                <LinkButton href={`/training/${course.id}/edit`} variant="secondary">
                  Sửa
                </LinkButton>
                <DeleteButton endpoint={`/api/training-courses/${course.id}`} redirectTo="/training" />
              </>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card title="Thông tin khóa học">
            <DescriptionList
              items={[
                { label: 'Trạng thái', value: <StatusBadge value={course.status} labels={COURSE_STATUS_LABELS} /> },
                { label: 'Hình thức', value: COURSE_TYPE_LABELS[course.course_type] },
                { label: 'Bắt buộc', value: course.is_mandatory ? <Badge tone="red">Bắt buộc</Badge> : 'Không' },
                { label: 'Giảng viên', value: course.trainer },
                { label: 'Đơn vị đào tạo', value: course.provider },
                { label: 'Thời gian', value: `${formatDate(course.start_date)} - ${formatDate(course.end_date)}` },
                { label: 'Thời lượng', value: course.duration_hours !== null ? `${formatNumber(course.duration_hours)} giờ` : null },
                { label: 'Địa điểm', value: course.location },
                { label: 'Học viên', value: `${course.enrolled_count}${course.capacity ? ` / ${course.capacity}` : ''}${full ? ' (đã đủ)' : ''}` },
                { label: 'Hoàn thành', value: course.completed_count },
                { label: 'Chi phí / người', value: formatCurrency(course.cost_per_person) },
                ...(canManage ? [{ label: 'Tổng chi phí', value: formatCurrency(course.total_cost) }] : []),
                { label: 'Nội dung', value: course.description, full: true },
              ]}
            />
          </Card>
          {mine && (
            <Card title="Kết quả của tôi">
              <DescriptionList
                items={[
                  { label: 'Trạng thái', value: <StatusBadge value={mine.status} labels={ENROLLMENT_STATUS_LABELS} tones={ENROLLMENT_TONES} /> },
                  { label: 'Điểm', value: formatNumber(mine.score) },
                  {
                    label: 'Chứng chỉ',
                    value: mine.certificate_url ? (
                      <a href={mine.certificate_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                        Xem chứng chỉ
                      </a>
                    ) : null,
                  },
                ]}
              />
              {(mine.status === 'attending' || mine.status === 'completed' || mine.status === 'failed') && (
                <div className="mt-5 border-t border-slate-200 pt-4">
                  <EntityForm
                    sections={feedbackFormSections()}
                    initialValues={mine as unknown as Record<string, unknown>}
                    endpoint={`/api/training-enrollments/${mine.id}/feedback`}
                    method="POST"
                    submitLabel="Gửi đánh giá"
                  />
                </div>
              )}
            </Card>
          )}
        </div>

        {canManage && (
          <div className="space-y-6 lg:col-span-2">
            <Card
              title={`Học viên (${enrollments.length})`}
              flush
              actions={
                course.status !== 'completed' && course.status !== 'cancelled' && !full && (
                  <ModalForm
                    triggerLabel="+ Thêm học viên"
                    triggerSize="sm"
                    title="Thêm học viên"
                    description={course.title}
                    size="md"
                    sections={[{ fields: [{ name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees, colSpan: 2 }] }]}
                    endpoint={`/api/training-courses/${course.id}/enrollments`}
                    method="POST"
                    submitLabel="Thêm vào khóa học"
                  />
                )
              }
            >
              <DataTable
                rows={enrollments}
                rowKey={(r) => r.id}
                emptyText="Chưa có học viên"
                columns={[
                  { key: 'employee_name', header: 'Nhân viên', render: (r) => `${r.employee_name} (${r.employee_code})` },
                  { key: 'department_name', header: 'Phòng ban' },
                  { key: 'score', header: 'Điểm', align: 'right', render: (r) => formatNumber(r.score) },
                  { key: 'feedback_rating', header: 'Đánh giá KH', render: (r) => (r.feedback_rating ? <span className="text-amber-500">{'★'.repeat(r.feedback_rating)}</span> : '—') },
                  {
                    key: 'status',
                    header: 'Trạng thái',
                    render: (r) => <StatusBadge value={r.status} labels={ENROLLMENT_STATUS_LABELS} tones={ENROLLMENT_TONES} />,
                  },
                  {
                    key: 'actions',
                    header: '',
                    align: 'right',
                    render: (r) => (
                      <div className="flex justify-end gap-1">
                        <Link href={`/training/enrollments/${r.id}`} className="rounded-md border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-50">
                          Cập nhật
                        </Link>
                        <DeleteButton endpoint={`/api/training-enrollments/${r.id}`} />
                      </div>
                    ),
                  },
                ]}
              />
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
