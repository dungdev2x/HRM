import { ActionButton, DeleteButton } from '@/components/ui/ActionButton';
import { BooleanBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { isoWeekday, parseDate } from '@/lib/workdays';
import { listHolidays } from '@/services/holiday.service';
import { yearOptions } from '@/services/lookup.service';
import type { Holiday } from '@/types';

export const metadata = { title: 'Ngày lễ' };

const WEEKDAY_LABELS = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

export default async function HolidaysPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('holidays');
  const sp = await searchParams;
  const year = sp.year ?? String(new Date().getFullYear());
  const rows = await listHolidays({ year, search: sp.search });
  const canManage = can(user.role, 'holidays', 'manage');

  const columns: Column<Holiday>[] = [
    {
      key: 'holiday_date',
      header: 'Ngày',
      render: (r) => (r.is_recurring ? `${formatDate(r.holiday_date).slice(0, 5)} (hằng năm)` : formatDate(r.holiday_date)),
    },
    { key: 'weekday', header: 'Thứ', render: (r) => (r.is_recurring ? '—' : WEEKDAY_LABELS[isoWeekday(parseDate(r.holiday_date))]) },
    { key: 'name', header: 'Tên ngày lễ', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'is_paid', header: 'Hưởng lương', render: (r) => <BooleanBadge value={r.is_paid} /> },
    { key: 'description', header: 'Mô tả' },
  ];
  if (canManage) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <LinkButton href={`/holidays/${r.id}/edit`} variant="secondary" size="sm">
            Sửa
          </LinkButton>
          <DeleteButton endpoint={`/api/holidays/${r.id}`} />
        </div>
      ),
    });
  }

  return (
    <>
      <PageHeader
        title="Ngày nghỉ lễ"
        description="Ngày lễ được loại trừ khi tính ngày công chuẩn và số ngày nghỉ phép"
        actions={
          canManage && (
            <>
              <ActionButton
                endpoint="/api/holidays/generate"
                size="md"
                promptMessage="Tạo các ngày lễ cố định (01/01, 30/04, 01/05, 02/09 và ngày liền kề) cho năm:"
                promptField="year"
                promptRequired
              >
                Tạo ngày lễ cố định cho năm
              </ActionButton>
              <LinkButton href="/holidays/new">+ Thêm ngày lễ</LinkButton>
            </>
          )
        }
      />
      {canManage && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Lưu ý: Tết Âm lịch (5 ngày) và Giỗ Tổ Hùng Vương (10/3 âm lịch) thay đổi theo năm nên cần nhập thủ công theo thông báo của Chính phủ.
        </div>
      )}
      <Card flush>
        <FilterBar
          basePath="/holidays"
          values={{ ...sp, year }}
          fields={[
            { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên ngày lễ' },
          ]}
        />
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} emptyText="Chưa có ngày lễ nào trong năm" />
      </Card>
    </>
  );
}
