import type { ReactNode } from 'react';
import { PersonAvatar } from '@/components/tasks/TaskBits';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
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

/**
 * Hien thi mo ta khoa hoc dang van ban co cau truc nhe:
 * dong ket thuc bang ':' la tieu de muc, dong bat dau '- ' la gach dau dong, dong trong ngat doan.
 */
function CourseDescription({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = (): void => {
    if (bullets.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="ml-1 space-y-1.5">
          {bullets.map((b, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
              <span>{b}</span>
            </li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('- ')) {
      bullets.push(line.slice(2));
      continue;
    }
    flush();
    if (!line) continue;
    if (line.endsWith(':')) {
      blocks.push(
        <h3 key={`h-${blocks.length}`} className="pt-2 text-sm font-semibold text-slate-900">
          {line.slice(0, -1)}
        </h3>,
      );
      continue;
    }
    const m = /^([^:]{2,30}):\s(.+)$/.exec(line);
    blocks.push(
      <p key={`p-${blocks.length}`}>
        {m ? (
          <>
            <span className="font-medium text-slate-900">{m[1]}:</span> {m[2]}
          </>
        ) : (
          line
        )}
      </p>,
    );
  }
  flush();
  return <div className="space-y-3 text-sm leading-relaxed text-slate-700">{blocks}</div>;
}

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
                confirmTitle="Đăng ký khóa học"
                confirmMessage={`Bạn sẽ được ghi danh vào khóa đào tạo “${course.title}”. Bạn có thể hủy đăng ký trước khi khóa học bắt đầu.`}
                confirmLabel="Đăng ký"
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
                confirmTitle="Hủy đăng ký khóa học"
                confirmMessage={`Bạn sẽ bị rút khỏi danh sách học viên của khóa đào tạo “${course.title}”.`}
                confirmLabel="Hủy đăng ký"
              >
                Hủy đăng ký
              </ActionButton>
            )}
            {canManage && (
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/training/${course.id}/edit` },
                  { kind: 'separator' },
                  {
                    kind: 'delete',
                    endpoint: `/api/training-courses/${course.id}`,
                    redirectTo: '/training',
                    confirmTitle: 'Xóa khóa đào tạo',
                    confirmMessage: `Khóa đào tạo “${course.title}” cùng danh sách học viên đã đăng ký sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                  },
                ]}
              />
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Giới thiệu khóa học">
            {course.description ? (
              <CourseDescription text={course.description} />
            ) : (
              <p className="text-sm text-slate-400">Chưa có nội dung giới thiệu</p>
            )}
          </Card>

          {canManage ? (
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
                      <ActionMenu
                        items={[
                          { kind: 'link', label: 'Cập nhật kết quả', icon: 'edit', href: `/training/enrollments/${r.id}` },
                          { kind: 'separator' },
                          {
                            kind: 'delete',
                            endpoint: `/api/training-enrollments/${r.id}`,
                            label: 'Xóa khỏi khóa học',
                            confirmTitle: 'Xóa học viên khỏi khóa học',
                            confirmMessage: `${r.employee_name} sẽ bị xóa khỏi danh sách học viên cùng điểm số và đánh giá đã ghi nhận. Thao tác này không thể hoàn tác.`,
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </Card>
          ) : (
            <Card title={`Học viên tham gia (${enrollments.filter((e) => e.status !== 'cancelled').length})`}>
              {enrollments.filter((e) => e.status !== 'cancelled').length === 0 ? (
                <p className="text-sm text-slate-400">Chưa có học viên đăng ký</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {enrollments
                    .filter((e) => e.status !== 'cancelled')
                    .map((e) => (
                      <li key={e.id} className="flex items-center gap-3 rounded-lg border border-slate-100 px-3 py-2">
                        <PersonAvatar name={e.employee_name} size={32} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800">
                            {e.employee_name}
                            {e.employee_id === user.employee_id && <span className="ml-1 text-xs font-normal text-brand-700">(bạn)</span>}
                          </span>
                          <span className="block truncate text-xs text-slate-500">{e.department_name ?? '—'}</span>
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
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
      </div>
    </>
  );
}
