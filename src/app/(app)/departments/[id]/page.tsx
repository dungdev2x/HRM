import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { BooleanBadge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { query } from '@/lib/db';
import { findOr404 } from '@/lib/page';
import { formatDate } from '@/lib/format';
import { can } from '@/lib/permissions';
import { getDepartment, listDepartments } from '@/services/department.service';
import { EMPLOYEE_STATUS_LABELS, type EmployeeStatus } from '@/types';

interface DepartmentMember {
  id: number;
  employee_code: string;
  full_name: string;
  position_name: string | null;
  email: string | null;
  hire_date: string;
  status: EmployeeStatus;
}

export default async function DepartmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageAccess('departments');
  const { id } = await params;
  const department = await findOr404(getDepartment(Number(id)));
  const [members, children] = await Promise.all([
    query<DepartmentMember>(
      `SELECT e.id, e.employee_code, e.full_name, p.name AS position_name, e.email, e.hire_date, e.status
       FROM employees e LEFT JOIN positions p ON p.id = e.position_id
       WHERE e.department_id = ? AND e.deleted_at IS NULL AND e.status NOT IN ('resigned','terminated')
       ORDER BY p.level DESC, e.full_name`,
      [department.id],
    ),
    listDepartments().then((all) => all.filter((d) => d.parent_id === department.id)),
  ]);
  const canManage = can(user.role, 'departments', 'manage');
  const canViewEmployees = can(user.role, 'employees');

  return (
    <>
      <PageHeader
        title={department.name}
        description={`Mã: ${department.code}`}
        breadcrumbs={[{ label: 'Phòng ban', href: '/departments' }, { label: department.name }]}
        actions={
          canManage && (
            <ActionMenu
              variant="button"
              label="Thao tác"
              items={[
                { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/departments/${department.id}/edit` },
                { kind: 'separator' },
                {
                  kind: 'delete',
                  endpoint: `/api/departments/${department.id}`,
                  redirectTo: '/departments',
                  confirmTitle: 'Xóa phòng ban',
                  confirmMessage: `Phòng ban “${department.name}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                },
              ]}
            />
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Thông tin" className="lg:col-span-1">
          <DescriptionList
            columns={2}
            items={[
              { label: 'Trực thuộc', value: department.parent_name },
              { label: 'Trưởng phòng', value: department.manager_name },
              { label: 'Điện thoại', value: department.phone },
              { label: 'Email', value: department.email },
              { label: 'Địa điểm', value: department.location, full: true },
              { label: 'Số nhân sự', value: department.employee_count },
              { label: 'Trạng thái', value: <BooleanBadge value={department.is_active} yes="Hoạt động" no="Ngừng" /> },
              { label: 'Mô tả', value: department.description, full: true },
            ]}
          />
          {children.length > 0 && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <p className="mb-2 text-xs font-medium text-slate-500">Phòng ban con</p>
              <ul className="space-y-1 text-sm">
                {children.map((c) => (
                  <li key={c.id}>
                    <Link className="text-brand-700 hover:underline" href={`/departments/${c.id}`}>
                      {c.name}
                    </Link>{' '}
                    <span className="text-slate-400">({c.employee_count})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <Card title={`Nhân viên (${members.length})`} flush className="lg:col-span-2">
          <DataTable
            rows={members}
            rowKey={(r) => r.id}
            columns={[
              { key: 'employee_code', header: 'Mã NV' },
              {
                key: 'full_name',
                header: 'Họ tên',
                render: (r) =>
                  canViewEmployees ? (
                    <Link className="text-brand-700 hover:underline" href={`/employees/${r.id}`}>
                      {r.full_name}
                    </Link>
                  ) : (
                    r.full_name
                  ),
              },
              { key: 'position_name', header: 'Chức vụ' },
              { key: 'email', header: 'Email' },
              { key: 'hire_date', header: 'Ngày vào', render: (r) => formatDate(r.hire_date) },
              { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={EMPLOYEE_STATUS_LABELS} /> },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
