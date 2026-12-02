import { ChangeTimeline } from '@/components/employee-changes/ChangeTimeline';
import { DecisionDialog, type DecisionDialogProps } from '@/components/employee-changes/DecisionDialog';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Card } from '@/components/ui/Card';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getEmployeeAsOf, listEmployeeTimeline } from '@/services/employee-change.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { departmentOptions, employeeOptions, positionOptions } from '@/services/lookup.service';
import { EMPLOYMENT_TYPE_LABELS, toOptions } from '@/types/common';
import { EMPLOYEE_STATUS_LABELS, JOB_CHANGE_TYPE_LABELS } from '@/types/employee';
import { TRACKED_FIELDS, type TrackedField } from '@/types/employee-change';
import { EmployeeHeader } from '../EmployeeHeader';

/**
 * Tab "Qua trinh & quyet dinh": 1 dong thoi gian gop quyet dinh nhan su (ke ca sap hieu luc)
 * va qua trinh cong tac ghi nhan truoc day.
 */
export default async function EmployeeHistoryPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('employees');
  const { id } = await params;
  const e = await findOr404(getEmployeeForUser(Number(id), user));
  const canManage = can(user.role, 'employees', 'manage');
  const includeSalary = canManage || can(user.role, 'payroll', 'manage');
  const today = todayString();

  const [items, now, departments, positions, managers] = await Promise.all([
    listEmployeeTimeline(e.id, { includeSalary }),
    canManage ? getEmployeeAsOf(e.id, today, { includeSalary }) : Promise.resolve(null),
    canManage ? departmentOptions() : Promise.resolve([]),
    canManage ? positionOptions() : Promise.resolve([]),
    canManage ? employeeOptions() : Promise.resolve([]),
  ]);

  let dialog: DecisionDialogProps | null = null;
  if (canManage && now) {
    const current = {} as DecisionDialogProps['current'];
    for (const f of TRACKED_FIELDS as readonly TrackedField[]) {
      current[f] = { value: now.snapshot[f] === null ? '' : String(now.snapshot[f]), label: now.display[f] };
    }
    dialog = {
      employeeId: e.id,
      employeeName: e.full_name,
      today,
      current,
      canEditSalary: includeSalary,
      options: {
        department_id: departments,
        position_id: positions,
        manager_id: managers.filter((m) => Number(m.value) !== e.id),
        employment_type: toOptions(EMPLOYMENT_TYPE_LABELS),
        status: toOptions(EMPLOYEE_STATUS_LABELS),
      },
    };
  }

  return (
    <>
      <EmployeeHeader employee={e} active="history" canManage={canManage} />
      <Card
        title="Quá trình & quyết định"
        actions={
          dialog && (
            <div className="flex items-center gap-1">
              <DecisionDialog {...dialog} />
              <ActionMenu
                items={[
                  {
                    kind: 'modal',
                    label: 'Bổ sung lịch sử cũ',
                    icon: 'edit',
                    form: {
                      title: 'Bổ sung quá trình công tác',
                      description: 'Chỉ lưu vào lịch sử, không thay đổi hồ sơ hiện tại. Để thay đổi hồ sơ, dùng “Tạo quyết định”.',
                      endpoint: `/api/employees/${e.id}/histories`,
                      method: 'POST',
                      submitLabel: 'Ghi nhận',
                      initialValues: { effective_date: today },
                      sections: [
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
                      ],
                      successMessage: 'Đã bổ sung vào quá trình công tác',
                    },
                  },
                ]}
              />
            </div>
          )
        }
      >
        <ChangeTimeline employeeId={e.id} items={items} today={today} canManage={canManage} />
      </Card>
    </>
  );
}
