import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { can } from '@/lib/permissions';
import { getEmployeeBalances } from '@/services/leave-balance.service';
import { leaveTypeOptions } from '@/services/leave-type.service';
import { employeeOptions } from '@/services/lookup.service';
import { leaveRequestFormSections } from '../form-config';

export const metadata = { title: 'Tạo đơn nghỉ phép' };

export default async function NewLeaveRequestPage() {
  const user = await requirePageAccess('leave');
  const isManager = can(user.role, 'leave', 'manage');
  const today = todayString();
  const [leaveTypes, allEmployees, balances] = await Promise.all([
    leaveTypeOptions(),
    employeeOptions(),
    user.employee_id ? getEmployeeBalances(user.employee_id, Number(today.slice(0, 4))) : Promise.resolve([]),
  ]);
  const handoverEmployees = allEmployees.filter((e) => e.value !== user.employee_id);

  return (
    <>
      <PageHeader title="Tạo đơn nghỉ phép" breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: 'Tạo mới' }]} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          {!user.employee_id && !isManager ? (
            <p className="text-sm text-slate-500">Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên.</p>
          ) : (
            <EntityForm
              sections={leaveRequestFormSections({
                employees: isManager ? allEmployees : null,
                leaveTypes,
                handoverEmployees,
              })}
              initialValues={{ start_date: today, end_date: today, start_session: 'full', end_session: 'full' }}
              endpoint="/api/leave-requests"
              method="POST"
              redirectTo="/leave/:id"
              cancelHref="/leave"
              submitLabel="Gửi đơn"
            />
          )}
        </Card>
        {user.employee_id && (
          <Card title={`Quỹ phép năm ${today.slice(0, 4)} của bạn`} flush>
            <DataTable
              rows={balances}
              rowKey={(r) => r.id}
              emptyText="Chưa có quỹ phép (sẽ tự tạo khi gửi đơn)"
              columns={[
                { key: 'leave_type_name', header: 'Loại' },
                { key: 'used_days', header: 'Đã dùng', align: 'right' },
                { key: 'remaining_days', header: 'Còn lại', align: 'right', render: (r) => <strong>{r.remaining_days}</strong> },
              ]}
            />
            <p className="px-5 py-3 text-xs text-slate-500">
              Số ngày nghỉ được tính theo ngày làm việc (Thứ 2 – Thứ 6), không tính ngày lễ. Nghỉ nửa buổi được tính 0,5 ngày.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}
