import { ActionButton } from '@/components/ui/ActionButton';
import { StatusBadge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatNumber } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { listPayslipComponentValues } from '@/services/payroll-formula.service';
import { getPayslip } from '@/services/payroll.service';
import { getSettings } from '@/services/settings.service';
import { PIT_METHOD_LABELS } from '@/types/common';
import { PAYSLIP_STATUS_LABELS, type PayslipItem, type PayslipItemType } from '@/types/payroll';
import { FORMULA_COMPONENT_KIND_LABELS } from '@/types/payroll-formula';
import { PrintButton } from './PrintButton';

export const metadata = { title: 'Phiếu lương' };

const SECTION_TITLES: Record<PayslipItemType, string> = {
  earning: 'Các khoản thu nhập',
  deduction: 'Các khoản khấu trừ',
  employer_contribution: 'Doanh nghiệp đóng (không trừ vào lương)',
  info: 'Thông tin thuế',
};

function ItemTable({ title, items, total }: { title: string; items: PayslipItem[]; total?: number }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          {items.map((it) => (
            <tr key={it.id}>
              <td className="py-1.5 text-slate-600">{it.name}</td>
              <td className="py-1.5 text-right">{formatCurrency(it.amount)}</td>
            </tr>
          ))}
          {total !== undefined && (
            <tr className="font-semibold">
              <td className="py-1.5">Tổng</td>
              <td className="py-1.5 text-right">{formatCurrency(total)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default async function PayslipPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('payroll');
  const { id } = await params;
  const canManage = can(user.role, 'payroll', 'manage');
  const { payslip: p, items } = await findOr404(getPayslip(Number(id), user, canManage));
  const [company, formulaValues] = await Promise.all([getSettings('company'), listPayslipComponentValues(p.id)]);
  const byType = (t: PayslipItemType): PayslipItem[] => items.filter((i) => i.item_type === t);
  const sumOf = (list: PayslipItem[]): number => list.reduce((s, i) => s + i.amount, 0);

  return (
    <>
      <PageHeader
        title={`Phiếu lương ${p.period_name}`}
        breadcrumbs={
          canManage
            ? [{ label: 'Kỳ lương', href: '/payroll' }, { label: p.period_code, href: `/payroll/${p.payroll_period_id}` }, { label: p.employee_name }]
            : [{ label: 'Phiếu lương của tôi', href: '/payroll/my-payslips' }, { label: p.period_code }]
        }
        actions={
          <>
            <StatusBadge value={p.status} labels={PAYSLIP_STATUS_LABELS} />
            <a href={`/api/payslips/${p.id}/pdf`} download className={buttonClass('secondary', 'md')} data-tour="payslip-pdf">
              ⬇ Tải PDF
            </a>
            {canManage && p.status !== 'draft' && (
              <ActionButton
                endpoint={`/api/payslips/${p.id}/email`}
                size="md"
                confirmTitle="Gửi phiếu lương qua email"
                confirmMessage={`Phiếu lương kỳ ${p.period_name} (bản PDF) sẽ được gửi tới email của ${p.employee_name}.`}
                confirmLabel="Gửi email"
              >
                {p.email_sent_at ? 'Gửi lại email' : 'Gửi email'}
              </ActionButton>
            )}
            <PrintButton />
          </>
        }
      />
      <Card className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">{company['company.name']}</p>
            <p className="text-xs text-slate-500">{company['company.address']}</p>
            <p className="text-xs text-slate-500">MST: {company['company.tax_code']}</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold tracking-wide text-slate-900 uppercase">Phiếu lương</p>
            <p className="text-sm text-slate-500">{p.period_name}</p>
          </div>
        </div>

        <DescriptionList
          columns={3}
          items={[
            { label: 'Mã nhân viên', value: p.employee_code },
            { label: 'Họ tên', value: p.employee_name },
            { label: 'Phòng ban', value: p.department_name },
            { label: 'Chức vụ', value: p.position_name },
            { label: 'Ngân hàng', value: p.bank_name },
            { label: 'Số tài khoản', value: p.bank_account_no },
            { label: 'Lương cơ bản', value: formatCurrency(p.base_salary) },
            { label: 'Tỷ lệ hưởng lương', value: `${formatNumber(p.salary_rate)}%` },
            { label: 'Lương đóng bảo hiểm', value: formatCurrency(p.insurance_salary) },
            { label: 'Công chuẩn', value: formatNumber(p.standard_work_days) },
            { label: 'Công thực tế', value: formatNumber(p.actual_work_days) },
            { label: 'Nghỉ phép có lương', value: formatNumber(p.paid_leave_days) },
            { label: 'Nghỉ không lương', value: formatNumber(p.unpaid_leave_days) },
            { label: 'Nghỉ lễ hưởng lương', value: formatNumber(p.holiday_days) },
            { label: 'Giờ làm thêm', value: formatNumber(p.overtime_hours) },
            { label: 'Số người phụ thuộc', value: p.dependents_count },
          ]}
        />

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <ItemTable title={SECTION_TITLES.earning} items={byType('earning')} total={p.gross_income} />
          <ItemTable title={SECTION_TITLES.deduction} items={byType('deduction')} total={sumOf(byType('deduction'))} />
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">{SECTION_TITLES.info}</h3>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-1.5 text-slate-600">Cách tính thuế</td>
                  <td className="py-1.5 text-right">{PIT_METHOD_LABELS[p.pit_method]}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-slate-600">Giảm trừ bản thân</td>
                  <td className="py-1.5 text-right">{formatCurrency(p.personal_deduction)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-slate-600">Giảm trừ người phụ thuộc</td>
                  <td className="py-1.5 text-right">{formatCurrency(p.dependent_deduction)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-slate-600">Thu nhập làm thêm được miễn thuế</td>
                  <td className="py-1.5 text-right">{formatCurrency(p.overtime_tax_exempt)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-slate-600">Thu nhập tính thuế</td>
                  <td className="py-1.5 text-right">{formatCurrency(p.taxable_income)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ItemTable title={SECTION_TITLES.employer_contribution} items={byType('employer_contribution')} />
        </div>

        {formulaValues.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Thành phần tính theo công thức</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1.5 font-medium">Thành phần</th>
                  <th className="py-1.5 font-medium">Loại</th>
                  {canManage && <th className="py-1.5 font-medium">Công thức</th>}
                  <th className="py-1.5 text-right font-medium">Giá trị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {formulaValues.map((v) => (
                  <tr key={v.id}>
                    <td className="py-1.5 text-slate-600">{v.component_name}</td>
                    <td className="py-1.5 text-slate-500">{FORMULA_COMPONENT_KIND_LABELS[v.kind]}</td>
                    {canManage && (
                      <td className="max-w-xs py-1.5">
                        <code className="font-mono text-xs break-all text-slate-500">{v.formula}</code>
                      </td>
                    )}
                    <td className="py-1.5 text-right">{v.kind === 'info' ? formatNumber(Number(v.amount)) : formatCurrency(Number(v.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-xs text-slate-400">Khoản thu nhập / khấu trừ ở trên đã bao gồm các thành phần này; dòng &quot;Chỉ hiển thị&quot; không ảnh hưởng tiền lương.</p>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between rounded-lg bg-brand-50 px-5 py-4">
          <span className="text-sm font-semibold text-brand-700 uppercase">Thực lĩnh</span>
          <span className="text-2xl font-bold text-brand-700">{formatCurrency(p.net_salary)}</span>
        </div>
        {p.note && <p className="mt-4 text-sm text-slate-500">Ghi chú: {p.note}</p>}
      </Card>
    </>
  );
}
