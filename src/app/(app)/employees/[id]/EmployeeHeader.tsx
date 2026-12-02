import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { TabNav } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { EMPLOYEE_STATUS_LABELS, type EmployeeWithRelations } from '@/types';

export type EmployeeTab = 'overview' | 'tasks' | 'contracts' | 'dependents' | 'documents' | 'history';

const TABS: { key: EmployeeTab; label: string; path: string }[] = [
  { key: 'overview', label: 'Tổng quan', path: '' },
  { key: 'tasks', label: 'Công việc', path: '/tasks' },
  { key: 'contracts', label: 'Hợp đồng', path: '/contracts' },
  { key: 'dependents', label: 'Người phụ thuộc', path: '/dependents' },
  { key: 'documents', label: 'Tài liệu', path: '/documents' },
  { key: 'history', label: 'Quá trình & quyết định', path: '/history' },
];

export interface EmployeeHeaderProps {
  employee: EmployeeWithRelations;
  active: EmployeeTab;
  canManage: boolean;
}

/** Tieu de + thanh tab dung chung cho cac trang chi tiet nhan vien */
export function EmployeeHeader({ employee, active, canManage }: EmployeeHeaderProps) {
  const base = `/employees/${employee.id}`;
  return (
    <>
      <PageHeader
        title={employee.full_name}
        description={`${employee.employee_code} · ${employee.position_name ?? 'Chưa có chức vụ'} · ${employee.department_name ?? 'Chưa có phòng ban'}`}
        breadcrumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: employee.full_name }]}
        actions={
          <>
            <StatusBadge value={employee.status} labels={EMPLOYEE_STATUS_LABELS} />
            {canManage && (
              <>
                <LinkButton href={`/contracts/documents/new?employee_id=${employee.id}`} variant="secondary">
                  Tạo văn bản
                </LinkButton>
                <ActionMenu
                  variant="button"
                  label="Thao tác"
                  items={[
                    { kind: 'link', label: 'Chỉnh sửa hồ sơ', icon: 'edit', href: `${base}/edit` },
                    { kind: 'separator' },
                    {
                      kind: 'delete',
                      endpoint: `/api/employees/${employee.id}`,
                      redirectTo: '/employees',
                      confirmTitle: 'Xóa hồ sơ nhân viên',
                      confirmMessage: `Hồ sơ của nhân viên “${employee.full_name}” sẽ bị xóa khỏi danh sách. Thao tác này không thể hoàn tác.`,
                    },
                  ]}
                />
              </>
            )}
          </>
        }
      />
      <TabNav tabs={TABS.map((t) => ({ href: `${base}${t.path}`, label: t.label, active: t.key === active }))} />
    </>
  );
}
