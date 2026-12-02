import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import type { FormSection } from '@/components/ui/EntityForm';
import { EmptyState } from '@/components/ui/misc';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatNumber, todayString } from '@/lib/format';
import { employeeOptions, positionOptions } from '@/services/lookup.service';
import { listGradeEmployees, listSalaryGradeGroups } from '@/services/salary-grade.service';
import type { SelectOption } from '@/types';
import type { SalaryGradeWithStats } from '@/types/payroll';

export const metadata = { title: 'Thang bảng lương' };

function gradeSections(positions: SelectOption[], isEdit: boolean): FormSection[] {
  return [
    {
      fields: [
        { name: 'code', label: 'Mã ngạch', type: 'text', required: true, placeholder: 'VD: CV', disabled: isEdit },
        { name: 'name', label: 'Tên ngạch', type: 'text', required: true, placeholder: 'VD: Chuyên viên' },
        { name: 'step', label: 'Bậc', type: 'number', required: true, min: 1, max: 50, disabled: isEdit },
        { name: 'base_amount', label: 'Mức lương cơ bản (VNĐ)', type: 'money', required: true },
        { name: 'coefficient', label: 'Hệ số lương', type: 'number', step: 0.01, helpText: 'Tùy chọn, để tham chiếu' },
        { name: 'position_id', label: 'Chức vụ áp dụng', type: 'select', options: positions },
        { name: 'effective_from', label: 'Ngày hiệu lực', type: 'date', required: true },
        { name: 'description', label: 'Mô tả', type: 'text' },
        { name: 'is_active', label: 'Đang sử dụng', type: 'checkbox' },
        ...(isEdit
          ? [
              {
                name: 'sync_employees',
                label: 'Cập nhật lương cơ bản cho nhân viên đang hưởng bậc này (nếu đổi mức lương)',
                type: 'checkbox' as const,
                colSpan: 2 as const,
              },
            ]
          : []),
      ],
    },
  ];
}

export default async function SalaryGradesPage() {
  await requirePageAccess('payroll', 'manage');
  const [groups, positions, employees, gradeEmployees] = await Promise.all([
    listSalaryGradeGroups(),
    positionOptions(),
    employeeOptions(),
    listGradeEmployees(),
  ]);
  const holders = (id: number) => gradeEmployees.filter((e) => e.salary_grade_id === id);

  return (
    <>
      <PageHeader
        title="Thang bảng lương"
        description="Ngạch lương và các bậc lương; áp dụng bậc để cập nhật lương cơ bản của nhân viên"
        actions={
          <span data-tour="salary-grades-create">
            <ModalForm
              triggerLabel="+ Thêm bậc lương"
              title="Thêm bậc lương"
              description="Mỗi ngạch gồm nhiều bậc; nhập cùng mã ngạch để thêm bậc mới vào ngạch đó."
              sections={gradeSections(positions, false)}
              initialValues={{ step: 1, effective_from: todayString(), is_active: true }}
              endpoint="/api/salary-grades"
              method="POST"
              submitLabel="Thêm"
            />
          </span>
        }
      />
      {groups.length === 0 ? (
        <Card>
          <EmptyState title="Chưa có ngạch lương nào" description="Bấm “Thêm bậc lương” để tạo ngạch và bậc đầu tiên." />
        </Card>
      ) : (
        <div className="space-y-6" data-tour="salary-grades-table">
          {groups.map((g) => (
            <Card
              key={g.code}
              flush
              title={
                <span>
                  <span className="font-mono text-sm text-slate-500">{g.code}</span> · {g.name}
                  {g.position_name && <span className="ml-2 text-xs font-normal text-slate-500">({g.position_name})</span>}
                </span>
              }
            >
              <DataTable<SalaryGradeWithStats>
                rows={g.steps}
                rowKey={(r) => r.id}
                columns={[
                  { key: 'step', header: 'Bậc', render: (r) => <Badge tone="blue">Bậc {r.step}</Badge> },
                  { key: 'base_amount', header: 'Mức lương', align: 'right', render: (r) => <strong>{formatCurrency(r.base_amount)}</strong> },
                  { key: 'coefficient', header: 'Hệ số', align: 'right', render: (r) => (r.coefficient !== null ? formatNumber(r.coefficient) : '—') },
                  { key: 'effective_from', header: 'Hiệu lực từ', render: (r) => formatDate(r.effective_from) },
                  {
                    key: 'employees',
                    header: 'Nhân viên đang hưởng',
                    render: (r) => {
                      const list = holders(r.id);
                      return list.length === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span className="text-xs text-slate-600">
                          {list
                            .slice(0, 4)
                            .map((e) => e.full_name)
                            .join(', ')}
                          {list.length > 4 && ` +${list.length - 4}`}
                        </span>
                      );
                    },
                  },
                  { key: 'is_active', header: 'Trạng thái', render: (r) => (r.is_active ? <Badge tone="green">Đang dùng</Badge> : <Badge>Ngừng</Badge>) },
                  {
                    key: 'actions',
                    header: '',
                    align: 'right',
                    render: (r) => (
                      <ActionMenu
                        items={[
                          r.is_active && {
                            kind: 'modal',
                            label: 'Áp dụng cho nhân viên',
                            icon: 'user',
                            form: {
                              title: `Áp dụng ${r.code} bậc ${r.step}`,
                              description: `Lương cơ bản của nhân viên sẽ đổi thành ${formatCurrency(r.base_amount)} và ghi vào quá trình công tác.`,
                              size: 'md',
                              sections: [
                                {
                                  fields: [
                                    { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees, colSpan: 2 },
                                    { name: 'effective_date', label: 'Ngày hiệu lực', type: 'date', required: true },
                                    { name: 'decision_no', label: 'Số quyết định', type: 'text' },
                                    { name: 'note', label: 'Ghi chú', type: 'text', colSpan: 2 },
                                  ],
                                },
                              ],
                              initialValues: { effective_date: todayString() },
                              endpoint: `/api/salary-grades/${r.id}/apply`,
                              method: 'POST',
                              submitLabel: 'Áp dụng',
                            },
                          },
                          {
                            kind: 'modal',
                            label: 'Chỉnh sửa',
                            icon: 'edit',
                            form: {
                              title: `Sửa ${r.code} bậc ${r.step}`,
                              sections: gradeSections(positions, true),
                              initialValues: { ...r, sync_employees: false },
                              endpoint: `/api/salary-grades/${r.id}`,
                              method: 'PUT',
                              submitLabel: 'Lưu',
                            },
                          },
                          { kind: 'separator' },
                          Number(r.employee_count) === 0 && {
                            kind: 'delete',
                            endpoint: `/api/salary-grades/${r.id}`,
                            confirmTitle: 'Xóa bậc lương',
                            confirmMessage: `Bậc lương ${r.code} bậc ${r.step} sẽ bị xóa vĩnh viễn khỏi thang lương. Thao tác này không thể hoàn tác.`,
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
