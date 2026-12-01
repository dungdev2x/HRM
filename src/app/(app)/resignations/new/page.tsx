import { Card } from '@/components/ui/Card';
import type { FormFieldConfig } from '@/components/ui/EntityForm';
import { EntityForm } from '@/components/ui/EntityForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { can } from '@/lib/permissions';
import { employeeOptions } from '@/services/lookup.service';

export const metadata = { title: 'Tạo đơn nghỉ việc' };

export default async function NewResignationPage() {
  const user = await requirePageAccess('resignations');
  const canManage = can(user.role, 'resignations', 'manage');
  const employees = await employeeOptions();

  const fields: FormFieldConfig[] = [
    ...(canManage
      ? [{ name: 'employee_id', label: 'Nhân viên', type: 'select', options: employees, helpText: 'Để trống = đơn của chính bạn' } satisfies FormFieldConfig]
      : []),
    { name: 'submitted_date', label: 'Ngày nộp đơn', type: 'date' },
    { name: 'expected_last_day', label: 'Ngày làm việc cuối dự kiến', type: 'date', required: true, helpText: 'Lưu ý thời gian báo trước theo loại hợp đồng (30-45 ngày)' },
    { name: 'handover_to', label: 'Bàn giao công việc cho', type: 'select', options: employees.filter((e) => e.value !== user.employee_id) },
    { name: 'reason', label: 'Lý do nghỉ việc', type: 'textarea', required: true },
    { name: 'handover_note', label: 'Nội dung bàn giao', type: 'textarea' },
  ];

  return (
    <>
      <PageHeader title="Đơn xin nghỉ việc" breadcrumbs={[{ label: 'Nghỉ việc', href: '/resignations' }, { label: 'Tạo đơn' }]} />
      {!canManage && !user.employee_id ? (
        <Card>
          <p className="text-sm text-slate-500">Tài khoản của bạn chưa được liên kết với hồ sơ nhân viên.</p>
        </Card>
      ) : (
        <Card>
          <EntityForm
            sections={[{ fields }]}
            initialValues={{ submitted_date: todayString() }}
            endpoint="/api/resignations"
            method="POST"
            redirectTo="/resignations"
            cancelHref="/resignations"
            submitLabel="Gửi đơn"
          />
        </Card>
      )}
    </>
  );
}
