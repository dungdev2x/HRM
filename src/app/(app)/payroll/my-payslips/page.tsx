import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency, formatNumber } from '@/lib/format';
import { listMyPayslips } from '@/services/payroll.service';
import { PAYSLIP_STATUS_LABELS } from '@/types/payroll';

export const metadata = { title: 'Phiếu lương của tôi' };

export default async function MyPayslipsPage() {
  const user = await requirePageAccess('payroll');
  const payslips = user.employee_id ? await listMyPayslips(user.employee_id) : [];

  return (
    <>
      <PageHeader title="Phiếu lương của tôi" description="Các phiếu lương đã được phát hành" />
      <Card flush>
        {!user.employee_id ? (
          <EmptyState title="Tài khoản chưa liên kết hồ sơ nhân viên" description="Liên hệ phòng nhân sự để được hỗ trợ." />
        ) : (
          <DataTable
            rows={payslips}
            rowKey={(r) => r.id}
            emptyText="Chưa có phiếu lương nào được phát hành"
            columns={[
              {
                key: 'period_name',
                header: 'Kỳ lương',
                render: (r) => (
                  <Link href={`/payroll/payslips/${r.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.period_name}
                  </Link>
                ),
              },
              {
                key: 'days',
                header: 'Ngày công',
                align: 'right',
                render: (r) => `${formatNumber(r.actual_work_days + r.paid_leave_days + r.holiday_days)}/${formatNumber(r.standard_work_days)}`,
              },
              { key: 'gross_income', header: 'Tổng thu nhập', align: 'right', render: (r) => formatCurrency(r.gross_income) },
              {
                key: 'deductions',
                header: 'Khấu trừ',
                align: 'right',
                render: (r) => formatCurrency(r.gross_income - r.net_salary),
              },
              {
                key: 'net_salary',
                header: 'Thực lĩnh',
                align: 'right',
                render: (r) => <strong>{formatCurrency(r.net_salary)}</strong>,
              },
              { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={PAYSLIP_STATUS_LABELS} /> },
            ]}
          />
        )}
      </Card>
    </>
  );
}
