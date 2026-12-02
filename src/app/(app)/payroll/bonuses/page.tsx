import Link from 'next/link';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatCurrency } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { editablePeriodOptions, listBonusBatches } from '@/services/bonus.service';
import { yearOptions } from '@/services/lookup.service';
import { reviewCycleOptions } from '@/services/performance.service';
import { toOptions } from '@/types';
import { BONUS_STATUS_LABELS, BONUS_TYPE_LABELS, type BonusBatchWithStats } from '@/types/payroll';

export const metadata = { title: 'Thưởng & hoa hồng' };

export default async function BonusesPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('payroll', 'manage');
  const sp = await searchParams;
  const year = spNumber(sp.year);
  const [batches, periods, cycles] = await Promise.all([listBonusBatches(year), editablePeriodOptions(), reviewCycleOptions()]);
  const thisYear = new Date().getFullYear();

  return (
    <>
      <PageHeader
        title="Thưởng & hoa hồng"
        description="Lương tháng 13, thưởng theo KPI, hoa hồng. Đợt đã duyệt và gắn kỳ lương sẽ được cộng vào phiếu lương kỳ đó."
        actions={
          <span data-tour="bonuses-create">
            <ModalForm
              triggerLabel="+ Tạo đợt thưởng"
              title="Tạo đợt thưởng"
              description="Lương tháng 13 và thưởng KPI được hệ thống tự tính danh sách; hoa hồng / thưởng khác nhập tay sau khi tạo."
              sections={[
                {
                  title: 'Thông tin chung',
                  fields: [
                    { name: 'name', label: 'Tên đợt thưởng', type: 'text', required: true, placeholder: `VD: Lương tháng 13 năm ${thisYear}`, colSpan: 2 },
                    { name: 'bonus_type', label: 'Loại thưởng', type: 'select', required: true, options: toOptions(BONUS_TYPE_LABELS) },
                    { name: 'year', label: 'Năm', type: 'select', required: true, options: yearOptions() },
                    {
                      name: 'payroll_period_id',
                      label: 'Chi trả cùng kỳ lương',
                      type: 'select',
                      options: periods,
                      helpText: 'Để trống nếu chưa xác định; chỉ chọn được kỳ chưa duyệt',
                    },
                    { name: 'note', label: 'Ghi chú', type: 'text' },
                  ],
                },
                {
                  title: 'Lương tháng 13',
                  fields: [
                    {
                      name: 'min_months',
                      label: 'Số tháng làm việc tối thiểu',
                      type: 'number',
                      min: 0,
                      max: 12,
                      helpText: 'Thưởng = lương cơ bản × số tháng làm việc trong năm / 12',
                    },
                  ],
                },
                {
                  title: 'Thưởng theo KPI',
                  fields: [
                    { name: 'review_cycle_id', label: 'Kỳ đánh giá', type: 'select', options: cycles },
                    { name: 'max_factor', label: 'Hệ số tối đa', type: 'number', step: 0.1, min: 0, helpText: 'VD 1.5 = tối đa 150% mức mục tiêu' },
                    { name: 'target_amount', label: 'Mức thưởng mục tiêu / người (VNĐ)', type: 'money' },
                    {
                      name: 'target_percent',
                      label: 'Hoặc % lương cơ bản',
                      type: 'number',
                      step: 1,
                      min: 0,
                      helpText: 'Thưởng = mục tiêu × mức đạt (điểm đánh giá cuối, nếu chưa có thì tiến độ mục tiêu KPI)',
                    },
                  ],
                },
              ]}
              initialValues={{ bonus_type: 'thirteenth_month', year: thisYear, min_months: 1, max_factor: 1.5 }}
              endpoint="/api/bonus-batches"
              method="POST"
              redirectTo="/payroll/bonuses/:id"
              submitLabel="Tạo đợt thưởng"
            />
          </span>
        }
      />
      <Card flush>
        <FilterBar basePath="/payroll/bonuses" values={sp} fields={[{ name: 'year', label: 'Năm', type: 'select', options: yearOptions() }]} />
        <div data-tour="bonuses-table">
          <DataTable<BonusBatchWithStats>
            rows={batches}
            rowKey={(r) => r.id}
            emptyText="Chưa có đợt thưởng nào"
            columns={[
              {
                key: 'name',
                header: 'Đợt thưởng',
                render: (r) => (
                  <Link href={`/payroll/bonuses/${r.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.name}
                  </Link>
                ),
              },
              { key: 'bonus_type', header: 'Loại', render: (r) => <Badge tone="blue">{BONUS_TYPE_LABELS[r.bonus_type]}</Badge> },
              { key: 'year', header: 'Năm' },
              { key: 'period_code', header: 'Kỳ lương chi trả', render: (r) => r.period_code ?? <span className="text-slate-400">Chưa gắn</span> },
              { key: 'item_count', header: 'Số NV', align: 'right' },
              { key: 'total_amount', header: 'Tổng tiền', align: 'right', render: (r) => <strong>{formatCurrency(r.total_amount)}</strong> },
              { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={BONUS_STATUS_LABELS} /> },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (r) => (
                  <ActionMenu
                    items={[
                      { kind: 'link', label: 'Xem chi tiết', icon: 'view', href: `/payroll/bonuses/${r.id}` },
                      { kind: 'separator' },
                      r.status === 'draft' && {
                        kind: 'delete',
                        endpoint: `/api/bonus-batches/${r.id}`,
                        confirmTitle: 'Xóa đợt thưởng',
                        confirmMessage: `Đợt thưởng “${r.name}” sẽ bị xóa vĩnh viễn cùng toàn bộ khoản thưởng của nhân viên. Thao tác này không thể hoàn tác.`,
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </div>
      </Card>
    </>
  );
}
