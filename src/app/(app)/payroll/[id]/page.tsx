import Link from 'next/link';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { ModalForm } from '@/components/ui/ModalForm';
import { FilterBar } from '@/components/ui/FilterBar';
import { StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { findOr404, spNumber, type PageParams, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { departmentOptions, employeeOptions } from '@/services/lookup.service';
import { listAdjustments } from '@/services/payroll-adjustment.service';
import { getPeriod, listPayslips } from '@/services/payroll.service';
import {
  ADJUSTMENT_TYPE_LABELS,
  BANK_FILE_FORMAT_LABELS,
  BANK_FILE_FORMATS,
  PAYROLL_PERIOD_STATUS_LABELS,
  PAYSLIP_STATUS_LABELS,
  toAdjustmentOptions,
  type PayrollAdjustmentWithNames,
  type PayslipWithEmployee,
} from '@/types/payroll';
import { payrollPeriodEditSections } from '../form-config';

export const metadata = { title: 'Chi tiết kỳ lương' };

export default async function PayrollPeriodPage({ params, searchParams }: { params: PageParams; searchParams: PageSearchParams }) {
  const user = await requirePageAccess('payroll', 'manage');
  const { id } = await params;
  const sp = await searchParams;
  const period = await findOr404(getPeriod(Number(id)));
  const [payslips, departments, adjustments, employees] = await Promise.all([
    listPayslips(period.id, { search: sp.search, department_id: spNumber(sp.department_id) }),
    departmentOptions(false),
    listAdjustments(period.id),
    employeeOptions({ includeInactive: true }),
  ]);
  const canApprove = can(user.role, 'payroll', 'approve');
  const editable = period.status === 'draft' || period.status === 'calculated';

  const sum = (key: keyof PayslipWithEmployee): number => payslips.reduce((s, p) => s + Number(p[key] ?? 0), 0);
  const totalInsurance = sum('social_insurance') + sum('health_insurance') + sum('unemployment_insurance');

  const columns: Column<PayslipWithEmployee>[] = [
    { key: 'employee_code', header: 'Mã NV', render: (r) => <span className="font-mono text-xs">{r.employee_code}</span> },
    {
      key: 'employee_name',
      header: 'Họ tên',
      render: (r) => (
        <Link href={`/payroll/payslips/${r.id}`} className="font-medium text-brand-700 hover:underline">
          {r.employee_name}
        </Link>
      ),
    },
    { key: 'department_name', header: 'Phòng ban' },
    { key: 'base_salary', header: 'Lương CB', align: 'right', render: (r) => formatCurrency(r.base_salary) },
    {
      key: 'days',
      header: 'Công',
      align: 'right',
      render: (r) => `${formatNumber(r.actual_work_days + r.paid_leave_days + r.holiday_days)}/${formatNumber(r.standard_work_days)}`,
    },
    { key: 'overtime_pay', header: 'Tăng ca', align: 'right', render: (r) => formatCurrency(r.overtime_pay) },
    { key: 'total_allowances', header: 'Phụ cấp', align: 'right', render: (r) => formatCurrency(r.total_allowances) },
    { key: 'gross_income', header: 'Tổng thu nhập', align: 'right', render: (r) => formatCurrency(r.gross_income) },
    {
      key: 'insurance',
      header: 'Bảo hiểm',
      align: 'right',
      render: (r) => formatCurrency(r.social_insurance + r.health_insurance + r.unemployment_insurance),
    },
    { key: 'personal_income_tax', header: 'Thuế TNCN', align: 'right', render: (r) => formatCurrency(r.personal_income_tax) },
    {
      key: 'other',
      header: 'Khấu trừ khác',
      align: 'right',
      render: (r) => formatCurrency(r.penalty_deduction + r.advance_deduction + r.other_deductions),
    },
    {
      key: 'net_salary',
      header: 'Thực lĩnh',
      align: 'right',
      render: (r) => <strong className="text-slate-900">{formatCurrency(r.net_salary)}</strong>,
    },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={PAYSLIP_STATUS_LABELS} /> },
    {
      key: 'email_sent_at',
      header: 'Email',
      render: (r) =>
        r.email_sent_at ? (
          <span className="text-xs text-emerald-700" title={formatDateTime(r.email_sent_at)}>
            ✓ Đã gửi
          </span>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title={period.name}
        description={`Kỳ ${formatDate(period.start_date)} - ${formatDate(period.end_date)} · Công chuẩn ${formatNumber(period.standard_work_days)} ngày`}
        breadcrumbs={[{ label: 'Kỳ lương', href: '/payroll' }, { label: period.code }]}
        actions={
          <>
            <StatusBadge value={period.status} labels={PAYROLL_PERIOD_STATUS_LABELS} />
            {editable && (
              <ActionButton
                endpoint={`/api/payroll-periods/${period.id}/calculate`}
                variant="primary"
                size="md"
                confirmTitle={period.status === 'calculated' ? 'Tính lại lương' : 'Tính lương'}
                confirmMessage={
                  period.status === 'calculated'
                    ? `Toàn bộ phiếu lương của kỳ “${period.name}” sẽ được xóa và tạo lại từ dữ liệu chấm công, nghỉ phép, phụ cấp hiện tại. Các khoản điều chỉnh thủ công được giữ nguyên.`
                    : `Hệ thống sẽ tính lương cho toàn bộ nhân viên trong kỳ “${period.name}” dựa trên dữ liệu chấm công, nghỉ phép và phụ cấp.`
                }
                confirmLabel={period.status === 'calculated' ? 'Tính lại' : 'Tính lương'}
              >
                {period.status === 'calculated' ? 'Tính lại lương' : 'Tính lương'}
              </ActionButton>
            )}
            {period.status === 'calculated' && canApprove && (
              <ActionButton
                endpoint={`/api/payroll-periods/${period.id}/approve`}
                variant="success"
                size="md"
                confirmTitle="Duyệt bảng lương"
                confirmMessage={`Bảng lương kỳ “${period.name}” sẽ được duyệt và khóa lại. Sau khi duyệt, không thể tính lại hoặc điều chỉnh phiếu lương.`}
                confirmLabel="Duyệt"
                tone="success"
              >
                Duyệt bảng lương
              </ActionButton>
            )}
            {period.status === 'approved' && canApprove && (
              <ActionButton
                endpoint={`/api/payroll-periods/${period.id}/pay`}
                variant="success"
                size="md"
                confirmTitle="Xác nhận chi trả lương"
                confirmMessage={`Kỳ lương “${period.name}” sẽ được ghi nhận là đã chi trả cho toàn bộ nhân viên. Hãy chắc chắn rằng lệnh chuyển khoản đã được thực hiện.`}
                confirmLabel="Xác nhận đã chi trả"
                tone="success"
              >
                Xác nhận đã chi trả
              </ActionButton>
            )}
            {(period.status === 'approved' || period.status === 'paid') && (
              <ActionButton
                endpoint={`/api/payroll-periods/${period.id}/email`}
                size="md"
                confirmTitle="Gửi phiếu lương qua email"
                confirmMessage={`Phiếu lương PDF kỳ “${period.name}” sẽ được gửi tới email của từng nhân viên có địa chỉ email trong hồ sơ.`}
                confirmLabel="Gửi email"
              >
                Gửi phiếu lương qua email
              </ActionButton>
            )}
            {editable && (
              <ActionMenu
                variant="button"
                label="Thao tác"
                items={[
                  {
                    kind: 'modal',
                    label: 'Chỉnh sửa thông số',
                    icon: 'edit',
                    form: {
                      title: 'Thông số kỳ lương',
                      description: 'Sau khi sửa, bấm “Tính lại lương” để áp dụng.',
                      sections: payrollPeriodEditSections(),
                      initialValues: period as unknown as Record<string, unknown>,
                      endpoint: `/api/payroll-periods/${period.id}`,
                      method: 'PUT',
                    },
                  },
                ]}
              />
            )}
            {period.payslip_count > 0 && (
              <span className="relative" data-tour="payroll-bank-file">
                <details className="group relative">
                  <summary className={`${buttonClass('secondary', 'md')} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                    ⬇ File chuyển khoản
                  </summary>
                  <div className="absolute right-0 z-30 mt-1 w-56 rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg">
                    {BANK_FILE_FORMATS.map((f) => (
                      <a key={f} href={`/api/payroll-periods/${period.id}/bank-file?bank=${f}`} download className="block px-3 py-2 text-slate-700 hover:bg-slate-50">
                        {BANK_FILE_FORMAT_LABELS[f]}
                      </a>
                    ))}
                    <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">Mẫu cột tham khảo, cần đối chiếu với mẫu của ngân hàng.</p>
                  </div>
                </details>
              </span>
            )}
            {period.payslip_count > 0 && <ExportButtons endpoint="/api/exports/payslips" params={{ period_id: String(period.id) }} />}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Số phiếu lương" value={period.payslip_count} />
        <StatCard label="Tổng thu nhập" value={formatCurrency(period.total_gross)} tone="green" />
        <StatCard label="Tổng thực lĩnh" value={formatCurrency(period.total_net)} tone="purple" />
        <StatCard label="Bảo hiểm NLĐ" value={formatCurrency(totalInsurance)} tone="yellow" />
        <StatCard label="Chi phí doanh nghiệp" value={formatCurrency(period.total_employer_cost)} tone="red" />
      </div>

      <div className="grid gap-6 xl:grid-cols-4">
        <Card flush className="xl:col-span-3" title="Bảng lương">
          <FilterBar
            basePath={`/payroll/${period.id}`}
            values={sp}
            fields={[
              { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên hoặc mã nhân viên' },
              { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
            ]}
          />
          <DataTable
            columns={columns}
            rows={payslips}
            rowKey={(r) => r.id}
            emptyText={period.status === 'draft' ? 'Chưa tính lương. Nhấn "Tính lương" để tạo phiếu lương.' : 'Không có phiếu lương'}
            footer={
              payslips.length > 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-2.5 text-right">
                    Tổng cộng
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(sum('gross_income'))}</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(totalInsurance)}</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(sum('personal_income_tax'))}</td>
                  <td className="px-4 py-2.5 text-right">
                    {formatCurrency(sum('penalty_deduction') + sum('advance_deduction') + sum('other_deductions'))}
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(sum('net_salary'))}</td>
                  <td colSpan={2} />
                </tr>
              ) : undefined
            }
          />
        </Card>
        <div className="space-y-6">
          <Card title="Thông tin kỳ lương">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Tính lúc</dt>
                <dd>{formatDateTime(period.calculated_at)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Người duyệt</dt>
                <dd>{period.approver_name ?? '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Duyệt lúc</dt>
                <dd>{formatDateTime(period.approved_at)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Chi trả lúc</dt>
                <dd>{formatDateTime(period.paid_at)}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      <Card
        className="mt-6"
        flush
        title={`Điều chỉnh thủ công (${adjustments.length})`}
        actions={
          <>
            <span className="hidden text-xs text-slate-500 md:inline">
              Được giữ nguyên khi tính lại lương{period.status === 'calculated' ? ' · Mỗi thay đổi sẽ tự tính lại bảng lương' : ''}
            </span>
            {editable && (
              <ModalForm
                triggerLabel="+ Thêm điều chỉnh"
                triggerSize="sm"
                title="Thêm khoản điều chỉnh lương"
                description="Khoản cộng thêm hoặc khấu trừ thủ công cho một nhân viên trong kỳ này."
                endpoint={`/api/payroll-periods/${period.id}/adjustments`}
                method="POST"
                submitLabel="Thêm điều chỉnh"
                initialValues={{ adjustment_type: 'earning', is_taxable: true }}
                sections={[
                  {
                    fields: [
                      { name: 'employee_id', label: 'Nhân viên', type: 'select', required: true, options: employees },
                      { name: 'adjustment_type', label: 'Loại', type: 'select', required: true, options: toAdjustmentOptions() },
                      { name: 'name', label: 'Nội dung', type: 'text', required: true, placeholder: 'VD: Truy lĩnh lương tháng trước, Trừ tiền đồng phục' },
                      { name: 'amount', label: 'Số tiền (VNĐ)', type: 'money', required: true },
                      { name: 'note', label: 'Ghi chú', type: 'text' },
                      { name: 'is_taxable', label: 'Khoản cộng thêm chịu thuế TNCN', type: 'checkbox' },
                    ],
                  },
                ]}
              />
            )}
          </>
        }
      >
        <DataTable<PayrollAdjustmentWithNames>
          rows={adjustments}
          rowKey={(a) => a.id}
          emptyText="Chưa có khoản điều chỉnh nào"
          columns={[
            { key: 'employee_name', header: 'Nhân viên', render: (a) => `${a.employee_name} (${a.employee_code})` },
            {
              key: 'adjustment_type',
              header: 'Loại',
              render: (a) => (
                <Badge tone={a.adjustment_type === 'earning' ? 'green' : 'red'}>{ADJUSTMENT_TYPE_LABELS[a.adjustment_type]}</Badge>
              ),
            },
            { key: 'name', header: 'Nội dung' },
            {
              key: 'amount',
              header: 'Số tiền',
              align: 'right',
              render: (a) => (a.adjustment_type === 'earning' ? '+' : '−') + formatCurrency(a.amount),
            },
            {
              key: 'is_taxable',
              header: 'Chịu thuế',
              render: (a) => (a.adjustment_type === 'earning' ? (a.is_taxable ? 'Có' : 'Không') : '—'),
            },
            { key: 'note', header: 'Ghi chú' },
            { key: 'creator_name', header: 'Người tạo' },
            {
              key: 'actions',
              header: '',
              align: 'right',
              render: (a) =>
                editable ? (
                  <ActionMenu
                    items={[
                      {
                        kind: 'delete',
                        endpoint: `/api/payroll-adjustments/${a.id}`,
                        confirmTitle: 'Xóa khoản điều chỉnh',
                        confirmMessage: `Khoản điều chỉnh “${a.name}” của ${a.employee_name} sẽ bị xóa${period.status === 'calculated' ? ' và bảng lương sẽ được tính lại' : ''}. Thao tác này không thể hoàn tác.`,
                      },
                    ]}
                  />
                ) : null,
            },
          ]}
        />
      </Card>
    </>
  );
}
