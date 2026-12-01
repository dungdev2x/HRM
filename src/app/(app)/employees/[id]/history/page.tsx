import { StatusBadge, type BadgeTone } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ModalForm } from '@/components/ui/ModalForm';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listJobHistories } from '@/services/employee-profile.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { departmentOptions, positionOptions } from '@/services/lookup.service';
import { JOB_CHANGE_TYPE_LABELS, toOptions, type JobChangeType } from '@/types';
import { EmployeeHeader } from '../EmployeeHeader';

const CHANGE_TONES: Partial<Record<JobChangeType, BadgeTone>> = {
  hire: 'green',
  promotion: 'purple',
  transfer: 'blue',
  salary_change: 'yellow',
  demotion: 'orange',
  termination: 'red',
};

function arrow(from: string | null, to: string | null): string {
  if (!from && !to) return '—';
  if (from === to) return to ?? '—';
  return `${from ?? '—'} → ${to ?? '—'}`;
}

export default async function EmployeeHistoryPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('employees');
  const { id } = await params;
  const e = await findOr404(getEmployeeForUser(Number(id), user));
  const canManage = can(user.role, 'employees', 'manage');
  const [rows, departments, positions] = await Promise.all([
    listJobHistories(e.id),
    canManage ? departmentOptions(false) : Promise.resolve([]),
    canManage ? positionOptions(false) : Promise.resolve([]),
  ]);

  return (
    <>
      <EmployeeHeader employee={e} active="history" canManage={canManage} />
      <div className="space-y-6">
        <Card title="Quá trình công tác" flush
          actions={
            canManage && (
              <ModalForm
                triggerLabel="+ Ghi nhận thay đổi"
                triggerSize="sm"
                title="Ghi nhận thay đổi công tác"
                description="Chỉ lưu vào lịch sử, không thay đổi hồ sơ hiện tại. Muốn đổi phòng ban/chức vụ/lương hãy sửa hồ sơ."
                endpoint={`/api/employees/${e.id}/histories`}
                method="POST"
                submitLabel="Ghi nhận"
                initialValues={{
                  effective_date: todayString(),
                  from_department_id: e.department_id,
                  to_department_id: e.department_id,
                  from_position_id: e.position_id,
                  to_position_id: e.position_id,
                  old_salary: e.base_salary,
                  new_salary: e.base_salary,
                }}
                sections={[
                  {
                    fields: [
                      { name: 'change_type', label: 'Loại thay đổi', type: 'select', required: true, options: toOptions(JOB_CHANGE_TYPE_LABELS) },
                      { name: 'effective_date', label: 'Ngày hiệu lực', type: 'date', required: true },
                      { name: 'from_department_id', label: 'Từ phòng ban', type: 'select', options: departments },
                      { name: 'to_department_id', label: 'Đến phòng ban', type: 'select', options: departments },
                      { name: 'from_position_id', label: 'Từ chức vụ', type: 'select', options: positions },
                      { name: 'to_position_id', label: 'Đến chức vụ', type: 'select', options: positions },
                      { name: 'old_salary', label: 'Lương cũ', type: 'money' },
                      { name: 'new_salary', label: 'Lương mới', type: 'money' },
                      { name: 'decision_no', label: 'Số quyết định', type: 'text' },
                      { name: 'note', label: 'Ghi chú', type: 'text' },
                    ],
                  },
                ]}
                successMessage="Đã ghi nhận. Lưu ý: thao tác này chỉ lưu lịch sử, không thay đổi hồ sơ hiện tại."
              />
            )
          }
        >
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { key: 'effective_date', header: 'Ngày hiệu lực', render: (r) => formatDate(r.effective_date) },
              { key: 'change_type', header: 'Loại', render: (r) => <StatusBadge value={r.change_type} labels={JOB_CHANGE_TYPE_LABELS} tones={CHANGE_TONES} /> },
              { key: 'department', header: 'Phòng ban', render: (r) => arrow(r.from_department_name, r.to_department_name) },
              { key: 'position', header: 'Chức vụ', render: (r) => arrow(r.from_position_name, r.to_position_name) },
              ...(canManage
                ? [
                    {
                      key: 'salary',
                      header: 'Lương',
                      render: (r: (typeof rows)[number]) =>
                        r.old_salary === null && r.new_salary === null
                          ? '—'
                          : r.old_salary === r.new_salary
                            ? formatCurrency(r.new_salary)
                            : `${formatCurrency(r.old_salary)} → ${formatCurrency(r.new_salary)}`,
                    },
                  ]
                : []),
              { key: 'decision_no', header: 'Số QĐ' },
              { key: 'note', header: 'Ghi chú' },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
