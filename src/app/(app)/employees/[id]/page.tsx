import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, label, todayString } from '@/lib/format';
import { findOr404, type PageParams, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { countScheduledChanges, getEmployeeAsOf } from '@/services/employee-change.service';
import { getEmployeeForUser } from '@/services/employee.service';
import {
  EDUCATION_LEVEL_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  MARITAL_STATUS_LABELS,
  PIT_METHOD_LABELS,
} from '@/types';
import { AsOfSnapshotCard } from './AsOfSnapshotCard';
import { EmployeeHeader } from './EmployeeHeader';

export default async function EmployeeDetailPage({ params, searchParams }: { params: PageParams; searchParams: PageSearchParams }) {
  const user = await requirePageAccess('employees');
  const { id } = await params;
  const e = await findOr404(getEmployeeForUser(Number(id), user));
  const canManage = can(user.role, 'employees', 'manage');
  const showSalary = can(user.role, 'payroll', 'manage') || canManage;
  // "Xem ho so tai ngay": ?as_of=YYYY-MM-DD
  const today = todayString();
  const asOfParam = (await searchParams).as_of;
  const asOf = asOfParam && /^\d{4}-\d{2}-\d{2}$/.test(asOfParam) ? asOfParam : null;
  const [snapshot, scheduledCount] = await Promise.all([
    getEmployeeAsOf(e.id, asOf ?? today, { includeSalary: showSalary }),
    countScheduledChanges(e.id),
  ]);

  return (
    <>
      <EmployeeHeader employee={e} active="overview" canManage={canManage} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <div className="flex flex-col items-center text-center">
            {e.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={e.avatar_url} alt={e.full_name} className="h-28 w-28 rounded-full object-cover" />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-full bg-brand-100 text-3xl font-semibold text-brand-700">
                {e.full_name.charAt(0)}
              </div>
            )}
            <p className="mt-3 text-lg font-semibold">{e.full_name}</p>
            <p className="text-sm text-slate-500">{e.position_name ?? '—'}</p>
            {e.department_id && (
              <Link href={`/departments/${e.department_id}`} className="text-sm text-brand-700 hover:underline">
                {e.department_name}
              </Link>
            )}
          </div>
          <div className="mt-6 border-t border-slate-200 pt-4">
            <DescriptionList
              items={[
                { label: 'Email', value: e.email, full: true },
                { label: 'Điện thoại', value: e.phone },
                { label: 'Quản lý trực tiếp', value: e.manager_id ? <Link className="text-brand-700 hover:underline" href={`/employees/${e.manager_id}`}>{e.manager_name}</Link> : null },
              ]}
            />
          </div>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <AsOfSnapshotCard data={snapshot} selected={asOf} scheduledCount={scheduledCount} showSalary={showSalary} />
          <Card title="Thông tin cá nhân">
            <DescriptionList
              columns={3}
              items={[
                { label: 'Giới tính', value: GENDER_LABELS[e.gender] },
                { label: 'Ngày sinh', value: formatDate(e.date_of_birth) },
                { label: 'Nơi sinh', value: e.place_of_birth },
                { label: 'Quốc tịch', value: e.nationality },
                { label: 'Dân tộc', value: e.ethnicity },
                { label: 'Hôn nhân', value: MARITAL_STATUS_LABELS[e.marital_status] },
                { label: 'Trình độ', value: label(EDUCATION_LEVEL_LABELS, e.education_level) },
                { label: 'Chuyên ngành', value: e.major },
                { label: 'Email cá nhân', value: e.personal_email },
                { label: 'Số CCCD', value: e.national_id },
                { label: 'Ngày cấp', value: formatDate(e.national_id_issued_date) },
                { label: 'Nơi cấp', value: e.national_id_issued_place },
                { label: 'Mã số thuế', value: e.tax_code },
                { label: 'Số sổ BHXH', value: e.social_insurance_no },
                { label: 'Địa chỉ hiện tại', value: e.current_address, full: true },
                { label: 'Hộ khẩu thường trú', value: e.permanent_address, full: true },
                {
                  label: 'Liên hệ khẩn cấp',
                  value: e.emergency_contact_name ? `${e.emergency_contact_name} (${e.emergency_contact_relation ?? '—'}) - ${e.emergency_contact_phone ?? ''}` : null,
                  full: true,
                },
              ]}
            />
          </Card>
          <Card title="Công việc">
            <DescriptionList
              columns={3}
              items={[
                { label: 'Loại hình', value: EMPLOYMENT_TYPE_LABELS[e.employment_type] },
                { label: 'Ngày vào làm', value: formatDate(e.hire_date) },
                { label: 'Kết thúc thử việc', value: formatDate(e.probation_end_date) },
                { label: 'Ngày nghỉ việc', value: formatDate(e.termination_date) },
                { label: 'Lý do nghỉ', value: e.termination_reason },
                ...(showSalary
                  ? [
                      { label: 'Lương cơ bản', value: formatCurrency(e.base_salary) },
                      { label: 'Lương đóng BH', value: formatCurrency(e.insurance_salary ?? e.base_salary) },
                      { label: 'Cách tính thuế TNCN', value: PIT_METHOD_LABELS[e.pit_method] },
                      { label: 'Đoàn viên công đoàn', value: e.is_union_member ? 'Có' : 'Không' },
                      { label: 'Ngân hàng', value: e.bank_name },
                      { label: 'Số tài khoản', value: e.bank_account_no ? `${e.bank_account_no} - ${e.bank_account_name ?? ''}` : null },
                    ]
                  : []),
                { label: 'Ghi chú', value: e.notes, full: true },
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
