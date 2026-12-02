import { ActionMenu } from '@/components/ui/ActionMenu';
import { BooleanBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ModalForm } from '@/components/ui/ModalForm';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listDependents } from '@/services/employee-profile.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { DEPENDENT_RELATIONSHIP_LABELS, toOptions, type EmployeeDependent } from '@/types';
import { EmployeeHeader } from '../EmployeeHeader';

export default async function EmployeeDependentsPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('employees');
  const { id } = await params;
  const e = await findOr404(getEmployeeForUser(Number(id), user));
  const canManage = can(user.role, 'employees', 'manage');
  const rows = await listDependents(e.id);

  const columns: Column<EmployeeDependent>[] = [
    { key: 'full_name', header: 'Họ tên' },
    { key: 'relationship', header: 'Quan hệ', render: (r) => DEPENDENT_RELATIONSHIP_LABELS[r.relationship] },
    { key: 'date_of_birth', header: 'Ngày sinh', render: (r) => formatDate(r.date_of_birth) },
    { key: 'tax_code', header: 'MST' },
    { key: 'is_tax_dependent', header: 'Giảm trừ gia cảnh', render: (r) => <BooleanBadge value={r.is_tax_dependent} /> },
    {
      key: 'period',
      header: 'Thời gian giảm trừ',
      render: (r) => `${formatDate(r.deduction_from)} → ${r.deduction_to ? formatDate(r.deduction_to) : 'nay'}`,
    },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <ActionMenu
          items={[
            {
              kind: 'delete',
              endpoint: `/api/employees/${e.id}/dependents/${r.id}`,
              confirmTitle: 'Xóa người phụ thuộc',
              confirmMessage: `Người phụ thuộc “${r.full_name}” sẽ bị xóa khỏi hồ sơ và không còn được tính giảm trừ gia cảnh. Thao tác này không thể hoàn tác.`,
            },
          ]}
        />
      ),
    });
  }

  return (
    <>
      <EmployeeHeader employee={e} active="dependents" canManage={canManage} />
      <div className="space-y-6">
        <Card title={`Người phụ thuộc (${rows.filter((r) => r.is_tax_dependent).length} đang giảm trừ)`} flush
          actions={
            canManage && (
              <ModalForm
                triggerLabel="+ Thêm người phụ thuộc"
                triggerSize="sm"
                title="Thêm người phụ thuộc"
                endpoint={`/api/employees/${e.id}/dependents`}
                method="POST"
                submitLabel="Thêm"
                initialValues={{ is_tax_dependent: true }}
                sections={[
                  {
                    fields: [
                      { name: 'full_name', label: 'Họ tên', type: 'text', required: true },
                      { name: 'relationship', label: 'Quan hệ', type: 'select', required: true, options: toOptions(DEPENDENT_RELATIONSHIP_LABELS) },
                      { name: 'date_of_birth', label: 'Ngày sinh', type: 'date' },
                      { name: 'national_id', label: 'Số CCCD', type: 'text' },
                      { name: 'tax_code', label: 'Mã số thuế NPT', type: 'text' },
                      { name: 'is_tax_dependent', label: 'Đăng ký giảm trừ gia cảnh', type: 'checkbox' },
                      { name: 'deduction_from', label: 'Giảm trừ từ ngày', type: 'date' },
                      { name: 'deduction_to', label: 'Giảm trừ đến ngày', type: 'date' },
                    ],
                  },
                ]}
              />
            )
          }
        >
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
        </Card>
      </div>
    </>
  );
}
