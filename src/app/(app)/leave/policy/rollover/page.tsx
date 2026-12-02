import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar } from '@/components/ui/FilterBar';
import { EmptyState, StatCard } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { viDate } from '@/lib/leave-policy/dates';
import { formatDays } from '@/lib/leave-policy/engine';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { listCarryOverExpiries, previewRollover, type RolloverRow } from '@/services/leave-policy.service';
import { ANNUAL_LEAVE_CODE, listLeaveTypes } from '@/services/leave-type.service';
import { yearOptions } from '@/services/lookup.service';
import { PolicyTabs } from '../PolicyTabs';
import { RolloverActions } from './RolloverActions';

export const metadata = { title: 'Kết chuyển phép cuối năm' };

type ExpiryRow = Awaited<ReturnType<typeof listCarryOverExpiries>>[number];

export default async function LeaveRolloverPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('leave', 'manage');
  const sp = await searchParams;
  const currentYear = new Date().getFullYear();
  // Mac dinh: thang 12 tro di ket chuyen nam hien tai, truoc do xem nam truoc
  const defaultFrom = new Date().getMonth() >= 10 ? currentYear : currentYear - 1;
  const fromYear = spNumber(sp.from_year, defaultFrom) ?? defaultFrom;
  const types = (await listLeaveTypes({ is_active: '1' })).filter((t) => Number(t.days_per_year) > 0);
  const fallback = types.find((t) => t.code === ANNUAL_LEAVE_CODE) ?? types[0];
  const typeId = spNumber(sp.leave_type_id, fallback?.id);

  const header = (
    <PageHeader
      title="Kết chuyển phép cuối năm"
      description="Chốt quỹ phép, chuyển phép chưa nghỉ sang năm sau theo mức tối đa và thời hạn của chính sách"
      breadcrumbs={[{ label: 'Đơn nghỉ phép', href: '/leave' }, { label: 'Chính sách phép năm', href: '/leave/policy' }, { label: 'Kết chuyển' }]}
    />
  );
  if (!typeId) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title="Chưa có loại phép tính theo quỹ năm" />
        </Card>
      </>
    );
  }

  const [preview, expiries] = await Promise.all([previewRollover(typeId, fromYear), listCarryOverExpiries(typeId, fromYear + 1)]);
  const alreadyDone = preview.rows.some((r) => r.existing_carry !== null);

  const columns: Column<RolloverRow>[] = [
    { key: 'employee_name', header: 'Nhân viên', render: (r) => <span>{r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span></span> },
    { key: 'department_name', header: 'Phòng ban', render: (r) => r.department_name ?? '—' },
    { key: 'annual_entitlement', header: `Phép ${fromYear}`, align: 'right', render: (r) => formatDays(r.annual_entitlement) },
    { key: 'carried_in', header: 'Tồn năm trước', align: 'right', render: (r) => formatDays(r.carried_in) },
    { key: 'adjustment', header: 'Điều chỉnh', align: 'right', render: (r) => formatDays(r.adjustment) },
    { key: 'used', header: 'Đã nghỉ', align: 'right', render: (r) => formatDays(r.used) },
    {
      key: 'remaining',
      header: 'Còn lại',
      align: 'right',
      render: (r) => <span className={r.remaining < 0 ? 'font-semibold text-red-600' : ''}>{formatDays(r.remaining)}</span>,
    },
    { key: 'carry', header: 'Chuyển sang', align: 'right', render: (r) => <strong className="text-emerald-700">{formatDays(r.carry)}</strong> },
    { key: 'forfeited', header: 'Không được chuyển', align: 'right', render: (r) => (r.forfeited > 0 ? <span className="text-amber-700">{formatDays(r.forfeited)}</span> : '0') },
    {
      key: 'status',
      header: `Năm ${fromYear + 1}`,
      align: 'center',
      render: (r) =>
        r.locked ? (
          <Badge tone="gray">Đã xử lý hết hạn</Badge>
        ) : r.existing_carry === null ? (
          <Badge tone="yellow">Chưa kết chuyển</Badge>
        ) : r.existing_carry === r.carry ? (
          <Badge tone="green">Đã kết chuyển</Badge>
        ) : (
          <Badge tone="blue">Sẽ cập nhật {formatDays(r.existing_carry)} → {formatDays(r.carry)}</Badge>
        ),
    },
  ];

  const expiryColumns: Column<ExpiryRow>[] = [
    { key: 'employee_name', header: 'Nhân viên', render: (r) => <span>{r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span></span> },
    { key: 'carried_over_days', header: 'Phép chuyển sang còn lại', align: 'right', render: (r) => formatDays(Number(r.carried_over_days)) },
    { key: 'carry_over_expires_on', header: 'Hạn sử dụng', render: (r) => viDate(r.carry_over_expires_on) },
    { key: 'carry_over_expired_days', header: 'Đã hủy do hết hạn', align: 'right', render: (r) => formatDays(Number(r.carry_over_expired_days)) },
    {
      key: 'processed',
      header: 'Trạng thái',
      align: 'center',
      render: (r) => (r.carry_over_processed_at ? <Badge tone="gray">Đã xử lý</Badge> : <Badge tone="blue">Đang trong hạn</Badge>),
    },
  ];

  const expiresOn = preview.rows.find((r) => r.expires_on)?.expires_on ?? null;
  const query = `leave_type_id=${typeId}&year=${fromYear}`;

  return (
    <>
      {header}
      <PolicyTabs active="rollover" query={query} />
      <Card flush className="mb-6">
        <FilterBar
          basePath="/leave/policy/rollover"
          values={{ leave_type_id: String(typeId), from_year: String(fromYear) }}
          fields={[
            { name: 'leave_type_id', label: 'Loại phép', type: 'select', options: types.map((t) => ({ value: t.id, label: t.name })) },
            { name: 'from_year', label: 'Kết chuyển từ năm', type: 'select', options: yearOptions() },
          ]}
        />
      </Card>

      {!preview.policy ? (
        <Card>
          <EmptyState title="Loại phép chưa có chính sách" description="Hãy cấu hình chính sách phép năm trước khi kết chuyển." />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Nhân viên" value={preview.rows.length} hint={`Đang làm việc sau 31/12/${fromYear}`} />
            <StatCard label="Tổng ngày chuyển sang" value={formatDays(preview.totalCarry)} hint={`Tối đa ${formatDays(preview.policy.carry_over_max_days)} ngày/người`} tone="green" />
            <StatCard label="Không được chuyển" value={formatDays(preview.totalForfeited)} hint="Phần vượt mức tối đa" tone="yellow" />
            <StatCard label="Hạn sử dụng" value={expiresOn ? viDate(expiresOn) : 'Không giới hạn'} hint={preview.policy.carry_over_enabled ? preview.policy.name : 'Chính sách không cho chuyển phép'} tone="purple" />
          </div>

          <Card title={`Xem trước kết chuyển ${fromYear} → ${fromYear + 1}`} actions={<RolloverActions leaveTypeId={typeId} fromYear={fromYear} employees={preview.rows.length} totalCarry={preview.totalCarry} totalForfeited={preview.totalForfeited} expiresOn={expiresOn} alreadyDone={alreadyDone} />} flush>
            <p className="border-b border-slate-200 px-5 py-3 text-sm text-slate-500">
              Số còn lại tính đến 31/12/{fromYear} theo chính sách (đã trừ phép tồn hết hạn chưa sử dụng). Tác vụ “Khởi tạo quỹ phép năm mới” ngày 01/01 cũng tự thực hiện bước này.
            </p>
            <DataTable columns={columns} rows={preview.rows} rowKey={(r) => r.employee_id} emptyText="Không có nhân viên" />
          </Card>

          <Card title={`Theo dõi hạn dùng phép chuyển sang năm ${fromYear + 1}`} flush>
            <DataTable columns={expiryColumns} rows={expiries} rowKey={(r) => r.id} emptyText={`Chưa có phép chuyển sang năm ${fromYear + 1}`} />
          </Card>
        </div>
      )}
    </>
  );
}
