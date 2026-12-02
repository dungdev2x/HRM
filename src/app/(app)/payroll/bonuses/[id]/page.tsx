import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import type { FormSection } from '@/components/ui/EntityForm';
import { StatCard } from '@/components/ui/misc';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDateTime, formatNumber } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { editablePeriodOptions, getBonusBatch, listBonusItems } from '@/services/bonus.service';
import { employeeOptions } from '@/services/lookup.service';
import type { SelectOption } from '@/types';
import { BONUS_STATUS_LABELS, BONUS_TYPE_LABELS, type BonusItemWithEmployee } from '@/types/payroll';

export const metadata = { title: 'Chi tiết đợt thưởng' };

function itemSections(employees: SelectOption[], lockEmployee: boolean): FormSection[] {
  return [
    {
      fields: [
        { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees, colSpan: 2, disabled: lockEmployee },
        { name: 'base_amount', label: 'Cơ sở tính (VNĐ)', type: 'money' },
        { name: 'factor', label: 'Hệ số', type: 'number', step: 0.01, min: 0 },
        { name: 'amount', label: 'Số tiền thưởng (VNĐ)', type: 'money', required: true },
        { name: 'note', label: 'Ghi chú', type: 'text' },
        { name: 'is_taxable', label: 'Chịu thuế TNCN', type: 'checkbox' },
      ],
    },
  ];
}

export default async function BonusBatchPage({ params }: { params: PageParams }) {
  await requirePageAccess('payroll', 'manage');
  const { id } = await params;
  const batch = await findOr404(getBonusBatch(Number(id)));
  const [items, employees, periods] = await Promise.all([listBonusItems(batch.id), employeeOptions(), editablePeriodOptions()]);
  const draft = batch.status === 'draft';
  const auto = batch.bonus_type === 'thirteenth_month' || batch.bonus_type === 'kpi';
  const periodChoices =
    batch.payroll_period_id && !periods.some((p) => p.value === batch.payroll_period_id)
      ? [...periods, { value: batch.payroll_period_id, label: batch.period_code ?? '' }]
      : periods;

  return (
    <>
      <PageHeader
        title={batch.name}
        description={`${BONUS_TYPE_LABELS[batch.bonus_type]} · năm ${batch.year}`}
        breadcrumbs={[{ label: 'Thưởng & hoa hồng', href: '/payroll/bonuses' }, { label: batch.name }]}
        actions={
          <>
            <StatusBadge value={batch.status} labels={BONUS_STATUS_LABELS} />
            {draft && (
              <ActionButton
                endpoint={`/api/bonus-batches/${batch.id}/approve`}
                variant="success"
                size="md"
                confirmTitle="Duyệt đợt thưởng"
                confirmMessage={`Đợt thưởng “${batch.name}” với tổng ${formatCurrency(batch.total_amount)} cho ${batch.item_count} nhân viên sẽ được duyệt và khóa chỉnh sửa.`}
                confirmLabel="Duyệt"
                tone="success"
              >
                Duyệt
              </ActionButton>
            )}
            <ActionMenu
              variant="button"
              label="Thao tác"
              items={[
                draft &&
                  auto && {
                    kind: 'action',
                    label: 'Tính lại danh sách',
                    icon: 'refresh',
                    endpoint: `/api/bonus-batches/${batch.id}/regenerate`,
                    confirmTitle: 'Tính lại danh sách thưởng',
                    confirmMessage: 'Danh sách thưởng sẽ được tạo lại theo dữ liệu hiện tại. Các khoản đã chỉnh sửa thủ công sẽ bị ghi đè.',
                    confirmLabel: 'Tính lại',
                    tone: 'warning',
                  },
                batch.status === 'approved' && {
                  kind: 'action',
                  label: 'Hủy duyệt',
                  icon: 'close',
                  endpoint: `/api/bonus-batches/${batch.id}/unapprove`,
                  confirmTitle: 'Hủy duyệt đợt thưởng',
                  confirmMessage: `Đợt thưởng “${batch.name}” sẽ quay về trạng thái nháp để chỉnh sửa và không còn được cộng vào phiếu lương cho đến khi duyệt lại.`,
                  confirmLabel: 'Hủy duyệt',
                  tone: 'warning',
                },
                draft && {
                  kind: 'modal',
                  label: 'Chỉnh sửa thông tin',
                  icon: 'edit',
                  form: {
                    title: 'Sửa đợt thưởng',
                    size: 'md',
                    sections: [
                      {
                        fields: [
                          { name: 'name', label: 'Tên đợt thưởng', type: 'text', required: true, colSpan: 2 },
                          { name: 'payroll_period_id', label: 'Chi trả cùng kỳ lương', type: 'select', options: periodChoices, colSpan: 2 },
                          { name: 'note', label: 'Ghi chú', type: 'text', colSpan: 2 },
                        ],
                      },
                    ],
                    initialValues: { name: batch.name, payroll_period_id: batch.payroll_period_id, note: batch.note },
                    endpoint: `/api/bonus-batches/${batch.id}`,
                    method: 'PUT',
                  },
                },
                { kind: 'separator' },
                draft && {
                  kind: 'delete',
                  endpoint: `/api/bonus-batches/${batch.id}`,
                  redirectTo: '/payroll/bonuses',
                  confirmTitle: 'Xóa đợt thưởng',
                  confirmMessage: `Đợt thưởng “${batch.name}” sẽ bị xóa vĩnh viễn cùng toàn bộ khoản thưởng của nhân viên. Thao tác này không thể hoàn tác.`,
                },
              ]}
            />
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Số nhân viên" value={batch.item_count} />
        <StatCard label="Tổng tiền thưởng" value={formatCurrency(batch.total_amount)} tone="green" />
        <StatCard
          label="Kỳ lương chi trả"
          value={batch.period_code ?? '—'}
          hint={batch.period_code ? 'Cộng vào phiếu lương khi tính lương kỳ này' : 'Chưa gắn kỳ lương'}
          tone="purple"
          href={batch.payroll_period_id ? `/payroll/${batch.payroll_period_id}` : undefined}
        />
        <StatCard label="Người duyệt" value={batch.approver_name ?? '—'} hint={formatDateTime(batch.approved_at)} tone="yellow" />
      </div>

      {batch.status === 'approved' && batch.payroll_period_id && batch.period_status !== 'paid' && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Đợt thưởng đã duyệt. Vào kỳ lương <strong>{batch.period_code}</strong> và bấm “Tính lại lương” để cộng thưởng vào phiếu lương.
        </div>
      )}

      <Card
        flush
        title={`Danh sách thưởng (${items.length})`}
        actions={
          draft && (
            <ModalForm
              triggerLabel="+ Thêm nhân viên"
              triggerSize="sm"
              title="Thêm / cập nhật khoản thưởng"
              description="Nếu nhân viên đã có trong danh sách, khoản thưởng sẽ được cập nhật."
              sections={itemSections(employees, false)}
              initialValues={{ factor: 1, is_taxable: true }}
              endpoint={`/api/bonus-batches/${batch.id}/items`}
              method="POST"
              submitLabel="Lưu"
            />
          )
        }
      >
        <div data-tour="bonus-items-table">
          <DataTable<BonusItemWithEmployee>
            rows={items}
            rowKey={(r) => r.id}
            emptyText={auto ? 'Không có nhân viên đủ điều kiện' : 'Chưa có khoản thưởng. Bấm “Thêm nhân viên”.'}
            columns={[
              { key: 'employee_code', header: 'Mã NV', render: (r) => <span className="font-mono text-xs">{r.employee_code}</span> },
              { key: 'employee_name', header: 'Họ tên' },
              { key: 'department_name', header: 'Phòng ban' },
              { key: 'base_amount', header: 'Cơ sở tính', align: 'right', render: (r) => formatCurrency(r.base_amount) },
              { key: 'factor', header: 'Hệ số', align: 'right', render: (r) => formatNumber(r.factor) },
              { key: 'amount', header: 'Thưởng', align: 'right', render: (r) => <strong>{formatCurrency(r.amount)}</strong> },
              { key: 'is_taxable', header: 'Chịu thuế', render: (r) => (r.is_taxable ? <Badge tone="blue">Có</Badge> : <Badge>Không</Badge>) },
              { key: 'note', header: 'Ghi chú' },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (r) =>
                  draft ? (
                    <ActionMenu
                      items={[
                        {
                          kind: 'modal',
                          label: 'Chỉnh sửa',
                          icon: 'edit',
                          form: {
                            title: `Sửa thưởng: ${r.employee_name}`,
                            sections: itemSections(employees, true),
                            initialValues: r as unknown as Record<string, unknown>,
                            endpoint: `/api/bonus-items/${r.id}`,
                            method: 'PUT',
                          },
                        },
                        { kind: 'separator' },
                        {
                          kind: 'delete',
                          endpoint: `/api/bonus-items/${r.id}`,
                          confirmTitle: 'Xóa khoản thưởng',
                          confirmMessage: `Khoản thưởng ${formatCurrency(r.amount)} của ${r.employee_name} sẽ bị xóa khỏi đợt thưởng. Thao tác này không thể hoàn tác.`,
                        },
                      ]}
                    />
                  ) : null,
              },
            ]}
            footer={
              items.length > 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-2.5 text-right">
                    Tổng cộng
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(batch.total_amount)}</td>
                  <td colSpan={3} />
                </tr>
              ) : undefined
            }
          />
        </div>
      </Card>
    </>
  );
}
