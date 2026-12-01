import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { FilterBar } from '@/components/ui/FilterBar';
import { StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { monthOptions, yearOptions } from '@/services/lookup.service';
import { getInsuranceChanges } from '@/services/payroll-report.service';
import { INSURANCE_CHANGE_TYPE_LABELS, type InsuranceChangeRow } from '@/types/payroll';

export const metadata = { title: 'Báo cáo BHXH' };

export default async function InsuranceReportPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('payroll', 'manage');
  const sp = await searchParams;
  const now = new Date();
  const year = spNumber(sp.year, now.getFullYear())!;
  const month = spNumber(sp.month, now.getMonth() + 1)!;
  const rows = await getInsuranceChanges(year, month);
  const count = (t: InsuranceChangeRow['change_type']): number => rows.filter((r) => r.change_type === t).length;

  return (
    <>
      <PageHeader
        title={`Tăng / giảm lao động đóng BHXH tháng ${month}/${year}`}
        description="Tuyển mới, nghỉ việc, nghỉ không lương từ 14 ngày, điều chỉnh mức đóng (theo lịch sử lương)"
        actions={<ExportButtons endpoint="/api/payroll-reports/insurance" params={{ year: String(year), month: String(month) }} />}
      />
      <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
        Báo cáo tham khảo theo mẫu D02-LT, cần đối chiếu với biểu mẫu hiện hành của cơ quan BHXH trước khi nộp. Không gồm thực tập sinh và cộng
        tác viên.
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Tăng" value={count('increase')} tone="green" />
        <StatCard label="Giảm" value={count('decrease')} tone="red" />
        <StatCard label="Điều chỉnh mức đóng" value={count('adjust')} tone="purple" />
      </div>
      <Card flush>
        <FilterBar
          basePath="/payroll/insurance-report"
          values={{ year: String(year), month: String(month) }}
          fields={[
            { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
            { name: 'month', label: 'Tháng', type: 'select', options: monthOptions() },
          ]}
        />
        <div data-tour="insurance-report-table">
          <DataTable<InsuranceChangeRow>
            rows={rows}
            rowKey={(r) => `${r.change_type}-${r.employee_id}-${r.effective_date}`}
            emptyText="Không có biến động trong tháng"
            columns={[
              {
                key: 'change_type',
                header: 'Loại',
                render: (r) => (
                  <StatusBadge
                    value={r.change_type}
                    labels={INSURANCE_CHANGE_TYPE_LABELS}
                    tones={{ increase: 'green', decrease: 'red', adjust: 'purple' }}
                  />
                ),
              },
              { key: 'employee_code', header: 'Mã NV', render: (r) => <span className="font-mono text-xs">{r.employee_code}</span> },
              { key: 'employee_name', header: 'Họ tên' },
              { key: 'social_insurance_no', header: 'Số sổ BHXH' },
              { key: 'department_name', header: 'Phòng ban' },
              { key: 'reason', header: 'Lý do' },
              { key: 'effective_date', header: 'Từ ngày', render: (r) => formatDate(r.effective_date) },
              { key: 'old_salary', header: 'Mức đóng cũ', align: 'right', render: (r) => (r.old_salary !== null ? formatCurrency(r.old_salary) : '—') },
              { key: 'new_salary', header: 'Mức đóng mới', align: 'right', render: (r) => (r.new_salary !== null ? formatCurrency(r.new_salary) : '—') },
            ]}
          />
        </div>
      </Card>
    </>
  );
}
