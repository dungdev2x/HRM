import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { queryOne } from '@/lib/db';
import { getEditableProfile, listEmployeeDependents } from '@/services/profile-request.service';
import { ProfileRequestForm } from './ProfileRequestForm';

export const metadata = { title: 'Đề nghị cập nhật hồ sơ' };

export default async function NewProfileRequestPage() {
  const user = await requirePageAccess('profile_requests');
  if (!user.employee_id) redirect('/profile-requests');
  const pending = await queryOne<{ id: number }>(
    "SELECT id FROM profile_change_requests WHERE employee_id = ? AND status = 'pending' LIMIT 1",
    [user.employee_id],
  );
  if (pending) redirect(`/profile-requests/${pending.id}`);
  const [current, dependents] = await Promise.all([getEditableProfile(user.employee_id), listEmployeeDependents(user.employee_id)]);
  return (
    <>
      <PageHeader
        title="Đề nghị cập nhật hồ sơ"
        description="Sửa trực tiếp các ô cần thay đổi. Chỉ những thông tin khác với hồ sơ hiện tại mới được gửi cho phòng Nhân sự duyệt."
        breadcrumbs={[{ label: 'Yêu cầu cập nhật hồ sơ', href: '/profile-requests' }, { label: 'Tạo đề nghị' }]}
      />
      <ProfileRequestForm
        current={current}
        dependents={dependents
          .filter((d) => d.is_tax_dependent)
          .map((d) => ({ id: d.id, full_name: d.full_name, relationship: d.relationship, date_of_birth: d.date_of_birth }))}
      />
    </>
  );
}
