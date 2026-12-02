import { ActionButton } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { SUPER_ADMIN_ROLE } from '@/lib/permissions';
import { canReviewProfileRequests, getProfileRequest } from '@/services/profile-request.service';
import { DEPENDENT_RELATIONSHIP_LABELS, EDUCATION_LEVEL_LABELS, MARITAL_STATUS_LABELS } from '@/types/employee';
import {
  PROFILE_FIELD_LABELS,
  PROFILE_REQUEST_STATUS_LABELS,
  type ProfileEditableField,
} from '@/types/selfservice';
import { ReviewForm, type ReviewItem } from './ReviewForm';

export const metadata = { title: 'Đề nghị cập nhật hồ sơ' };

/** Hien gia tri than thien (dich ma enum) */
function pretty(field: ProfileEditableField, value: string | null): string {
  if (!value) return '(trống)';
  if (field === 'marital_status') return MARITAL_STATUS_LABELS[value as keyof typeof MARITAL_STATUS_LABELS] ?? value;
  if (field === 'education_level') return EDUCATION_LEVEL_LABELS[value as keyof typeof EDUCATION_LEVEL_LABELS] ?? value;
  return value;
}

export default async function ProfileRequestDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('profile_requests');
  const { id } = await params;
  const req = await findOr404(getProfileRequest(Number(id), user));
  const reviewer = canReviewProfileRequests(user) && (req.employee_id !== user.employee_id || user.role === SUPER_ADMIN_ROLE);
  const own = req.employee_id === user.employee_id;

  const items: ReviewItem[] = [
    ...(Object.keys(req.changes) as ProfileEditableField[]).map((f) => ({
      key: f,
      label: PROFILE_FIELD_LABELS[f] ?? f,
      before: pretty(f, req.changes[f]?.old ?? null),
      after: pretty(f, req.changes[f]?.new ?? null),
    })),
    ...(req.dependents_changes ?? []).map((d, i) =>
      d.action === 'add'
        ? {
            key: `add:${i}`,
            label: 'Thêm người phụ thuộc',
            before: '—',
            after: `${d.data.full_name} · ${DEPENDENT_RELATIONSHIP_LABELS[d.data.relationship]}${d.data.date_of_birth ? ` · ${formatDate(d.data.date_of_birth)}` : ''}${d.data.tax_code ? ` · MST ${d.data.tax_code}` : ''}`,
          }
        : { key: `remove:${d.dependent_id}`, label: 'Ngừng giảm trừ người phụ thuộc', before: d.full_name, after: '(ngừng giảm trừ)' },
    ),
  ];
  const applied = new Set(req.applied_fields ?? []);

  return (
    <>
      <PageHeader
        title={`Đề nghị cập nhật hồ sơ #${req.id}`}
        description={`${req.employee_name} (${req.employee_code})${req.department_name ? ` · ${req.department_name}` : ''}`}
        breadcrumbs={[{ label: 'Yêu cầu cập nhật hồ sơ', href: '/profile-requests' }, { label: `#${req.id}` }]}
        actions={
          <>
            <StatusBadge value={req.status} labels={PROFILE_REQUEST_STATUS_LABELS} />
            {own && req.status === 'pending' && (
              <ActionButton endpoint={`/api/profile-requests/${req.id}/cancel`} variant="secondary" size="md" confirmTitle="Hủy đề nghị cập nhật hồ sơ" confirmMessage="Đề nghị sẽ bị hủy và không được gửi tới phòng Nhân sự để duyệt. Thao tác này không thể hoàn tác." confirmLabel="Hủy đề nghị" tone="danger">
                Hủy đề nghị
              </ActionButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {reviewer && req.status === 'pending' ? (
            <ReviewForm requestId={req.id} items={items} />
          ) : (
            <Card title="Nội dung thay đổi" flush>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Thông tin</th>
                    <th>Hiện tại</th>
                    <th>Đề nghị</th>
                    {req.status === 'approved' && <th>Kết quả</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => (
                    <tr key={it.key}>
                      <td className="font-medium">{it.label}</td>
                      <td className="text-slate-500">{it.before}</td>
                      <td className="text-slate-900">{it.after}</td>
                      {req.status === 'approved' && (
                        <td>{applied.has(it.key) ? <span className="text-emerald-700">Đã cập nhật</span> : <span className="text-slate-400">Không duyệt</span>}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        <Card title="Thông tin đề nghị">
          <DescriptionList
            columns={2}
            items={[
              { label: 'Gửi lúc', value: formatDateTime(req.created_at) },
              { label: 'Số thay đổi', value: items.length },
              { label: 'Lý do', value: req.reason, full: true },
              {
                label: 'Giấy tờ kèm theo',
                value: req.attachment_url ? (
                  <a href={req.attachment_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                    Xem file
                  </a>
                ) : null,
                full: true,
              },
              { label: 'Người duyệt', value: req.reviewer_name },
              { label: 'Duyệt lúc', value: formatDateTime(req.reviewed_at) },
              { label: 'Ghi chú duyệt', value: req.review_note, full: true },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
