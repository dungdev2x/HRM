import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { requirePageAccess } from '@/lib/auth';
import { queryOne } from '@/lib/db';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { AccountSecurityActions } from '@/components/auth/AccountSecurityActions';
import { TwoFactorPanel } from '@/components/auth/TwoFactorPanel';
import { getUserSecurityInfo, passwordPolicyHint } from '@/services/security.service';
import {
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  type EmployeeWithRelations,
} from '@/types';

export const metadata = { title: 'Hồ sơ của tôi' };

export default async function ProfilePage() {
  const user = await requirePageAccess();
  const [security, passwordHint] = await Promise.all([getUserSecurityInfo(user.id), passwordPolicyHint()]);
  const employee = user.employee_id
    ? await queryOne<EmployeeWithRelations>(
        `SELECT e.*, d.name AS department_name, p.name AS position_name, m.full_name AS manager_name
         FROM employees e
         LEFT JOIN departments d ON d.id = e.department_id
         LEFT JOIN positions p ON p.id = e.position_id
         LEFT JOIN employees m ON m.id = e.manager_id
         WHERE e.id = ?`,
        [user.employee_id],
      )
    : null;

  return (
    <>
      <PageHeader title="Hồ sơ của tôi" description={`${user.email} · ${user.role_name}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Thông tin nhân viên" className="lg:col-span-2">
          {employee ? (
            <DescriptionList
              items={[
                { label: 'Mã nhân viên', value: employee.employee_code },
                { label: 'Họ tên', value: employee.full_name },
                { label: 'Giới tính', value: GENDER_LABELS[employee.gender] },
                { label: 'Ngày sinh', value: formatDate(employee.date_of_birth) },
                { label: 'Phòng ban', value: employee.department_name },
                { label: 'Chức vụ', value: employee.position_name },
                { label: 'Quản lý trực tiếp', value: employee.manager_name },
                { label: 'Loại hình', value: EMPLOYMENT_TYPE_LABELS[employee.employment_type] },
                { label: 'Ngày vào làm', value: formatDate(employee.hire_date) },
                { label: 'Trạng thái', value: <StatusBadge value={employee.status} labels={EMPLOYEE_STATUS_LABELS} /> },
                { label: 'Email công ty', value: employee.email },
                { label: 'Điện thoại', value: employee.phone },
                { label: 'Lương cơ bản', value: formatCurrency(employee.base_salary) },
                { label: 'Tài khoản ngân hàng', value: employee.bank_account_no ? `${employee.bank_account_no} - ${employee.bank_name ?? ''}` : null },
                { label: 'Mã số thuế', value: employee.tax_code },
                { label: 'Số sổ BHXH', value: employee.social_insurance_no },
                { label: 'Địa chỉ hiện tại', value: employee.current_address, full: true },
              ]}
            />
          ) : (
            <p className="text-sm text-slate-500">Tài khoản chưa được liên kết với hồ sơ nhân viên.</p>
          )}
          {/* Loi vao tu phuc vu: de nghi cap nhat ho so (fork P6) */}
          {employee && (
            <p className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
              Thông tin chưa đúng hoặc đã thay đổi?
              <Link href="/profile-requests/new" className="font-medium text-brand-700 hover:underline" data-tour="profile-request-entry">
                Đề nghị cập nhật thông tin →
              </Link>
            </p>
          )}
        </Card>
        <Card title="Đổi mật khẩu">
          <EntityForm
            endpoint="/api/auth/change-password"
            method="POST"
            submitLabel="Đổi mật khẩu"
            successMessage="Đổi mật khẩu thành công"
            sections={[
              {
                fields: [
                  { name: 'current_password', label: 'Mật khẩu hiện tại', type: 'password', required: true, colSpan: 2 },
                  { name: 'new_password', label: 'Mật khẩu mới', type: 'password', required: true, colSpan: 2, helpText: passwordHint },
                  { name: 'confirm_password', label: 'Nhập lại mật khẩu mới', type: 'password', required: true, colSpan: 2 },
                ],
              },
            ]}
          />
          {security.password_changed_at && (
            <p className="mt-3 text-xs text-slate-500">Đổi mật khẩu lần cuối: {formatDateTime(security.password_changed_at)}</p>
          )}
        </Card>
        <Card title="Xác thực 2 bước" className="lg:col-span-2">
          <TwoFactorPanel enabled={security.two_factor_enabled} recoveryCodesLeft={security.recovery_codes_left} />
        </Card>
        <Card title="Thông báo & phiên đăng nhập">
          <AccountSecurityActions emailEnabled={security.email_notifications} />
        </Card>
      </div>
    </>
  );
}
