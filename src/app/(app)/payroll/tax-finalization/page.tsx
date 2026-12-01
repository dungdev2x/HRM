import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { FilterBar } from '@/components/ui/FilterBar';
import { StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { yearOptions } from '@/services/lookup.service';
import { getTaxFinalization } from '@/services/payroll-report.service';
import type { TaxFinalizationRow } from '@/types/payroll';

export const metadata = { title: 'Quyết toán thuế TNCN' };

export default async function TaxFinalizationPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('payroll', 'manage');
  const sp = await searchParams;
  const year = spNumber(sp.year, new Date().getFullYear())!;
  const rows = await getTaxFinalization(year);
  const sum = (k: keyof TaxFinalizationRow): number => rows.reduce((s, r) => s + Number(r[k] ?? 0), 0);
  const refund = rows.filter((r) => r.difference < 0).reduce((s, r) => s - r.difference, 0);
  const extra = rows.filter((r) => r.difference > 0).reduce((s, r) => s + r.difference, 0);

  return (
    <>
      <PageHeader
        title={`Quyết toán thuế TNCN năm ${year}`}
        description="Tổng hợp từ các kỳ lương đã duyệt, chỉ nhân viên tính thuế lũy tiến (HĐLĐ từ 3 tháng)"
        actions={<ExportButtons endpoint="/api/payroll-reports/tax-finalization" params={{ year: String(year) }} />}
      />
      <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
        Số liệu mang tính <strong>tham khảo</strong> để đối chiếu, không thay thế tờ khai quyết toán chính thức (mẫu 05/QTT-TNCN). Giảm trừ bản
        thân tính đủ 12 tháng; giảm trừ người phụ thuộc theo số tháng đã đăng ký trong năm.
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Số người quyết toán" value={rows.length} />
        <StatCard label="Thuế đã khấu trừ" value={formatCurrency(sum('tax_withheld'))} />
        <StatCard label="Tổng phải nộp thêm" value={formatCurrency(extra)} tone="red" />
        <StatCard label="Tổng được hoàn" value={formatCurrency(refund)} tone="green" />
      </div>
      <Card flush>
        <FilterBar basePath="/payroll/tax-finalization" values={{ year: String(year) }} fields={[{ name: 'year', label: 'Năm', type: 'select', options: yearOptions() }]} />
        <div data-tour="tax-finalization-table">
          <DataTable<TaxFinalizationRow>
            rows={rows}
            rowKey={(r) => r.employee_id}
            emptyText="Chưa có kỳ lương đã duyệt trong năm"
            columns={[
              { key: 'employee_code', header: 'Mã NV', render: (r) => <span className="font-mono text-xs">{r.employee_code}</span> },
              { key: 'employee_name', header: 'Họ tên' },
              { key: 'months', header: 'Tháng', align: 'right' },
              { key: 'total_income', header: 'Tổng thu nhập', align: 'right', render: (r) => formatCurrency(r.total_income) },
              { key: 'insurance', header: 'Bảo hiểm', align: 'right', render: (r) => formatCurrency(r.insurance) },
              {
                key: 'deductions',
                header: 'Giảm trừ gia cảnh',
                align: 'right',
                render: (r) => formatCurrency(r.personal_deduction + r.dependent_deduction),
              },
              { key: 'annual_taxable_income', header: 'TN tính thuế', align: 'right', render: (r) => formatCurrency(r.annual_taxable_income) },
              { key: 'tax_due', header: 'Phải nộp', align: 'right', render: (r) => formatCurrency(r.tax_due) },
              { key: 'tax_withheld', header: 'Đã khấu trừ', align: 'right', render: (r) => formatCurrency(r.tax_withheld) },
              {
                key: 'difference',
                header: 'Chênh lệch',
                align: 'right',
                render: (r) =>
                  r.difference === 0 ? (
                    '0 ₫'
                  ) : (
                    <span className={r.difference > 0 ? 'font-medium text-red-600' : 'font-medium text-emerald-700'}>
                      {r.difference > 0 ? 'Nộp thêm ' : 'Hoàn '}
                      {formatCurrency(Math.abs(r.difference))}
                    </span>
                  ),
              },
            ]}
          />
        </div>
      </Card>
    </>
  );
}
