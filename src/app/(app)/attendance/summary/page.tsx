import { ActionButton } from '@/components/ui/ActionButton';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { ExportButtons } from '@/components/ui/ExportButtons';
import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatMinutes } from '@/lib/format';
import type { PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getLock } from '@/services/attendance-lock.service';
import { getAccessScope } from '@/lib/scope';
import { parseDate, isoWeekday } from '@/lib/workdays';
import { GRID_SYMBOLS, getMonthlyGrid, type AttendanceGridCell } from '@/services/attendance.service';
import { departmentOptions, monthOptions, yearOptions } from '@/services/lookup.service';
import { parseSummaryParams } from '@/app/api/attendance/summary/params';

export const metadata = { title: 'Bảng công tháng' };

const CELL_CLASSES: Record<AttendanceGridCell['status'], string> = {
  present: 'text-emerald-700',
  late: 'bg-amber-50 text-amber-700',
  early_leave: 'bg-orange-50 text-orange-700',
  absent: 'bg-red-50 text-red-600',
  on_leave: 'bg-violet-50 text-violet-700',
  holiday: 'bg-sky-50 text-sky-700',
  business_trip: 'bg-blue-50 text-blue-700',
  weekend: 'bg-slate-100',
  none: '',
};

const WEEKDAY_SHORT = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default async function AttendanceSummaryPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('attendance', 'approve');
  const sp = await searchParams;
  const { year, month, departmentId } = parseSummaryParams(sp);
  const scope = await getAccessScope(user, 'attendance');
  const ids = scope.kind === 'all' ? null : scope.kind === 'team' ? scope.employeeIds : [scope.employeeId ?? -1];
  const [grid, departments, lock] = await Promise.all([getMonthlyGrid(year, month, departmentId, ids), departmentOptions(), getLock(year, month)]);
  const canLock = can(user.role, 'attendance', 'manage');
  const exportHref = `/api/attendance/summary/export?year=${year}&month=${month}${departmentId ? `&department_id=${departmentId}` : ''}`;

  return (
    <>
      <PageHeader
        title={`Bảng công tháng ${month}/${year}`}
        description="Tổng hợp ngày công, đi muộn, nghỉ phép và làm thêm giờ của nhân viên"
        breadcrumbs={[{ label: 'Chấm công', href: '/attendance' }, { label: 'Bảng công tháng' }]}
        actions={
          <>
            {lock ? (
              <span title={`Khóa bởi ${lock.locked_by_name ?? 'hệ thống'} lúc ${lock.locked_at}`} data-tour="attendance-lock-status">
                <Badge tone="red">Đã khóa công</Badge>
              </span>
            ) : (
              <Badge tone="green">Đang mở</Badge>
            )}
            {canLock &&
              (lock ? (
                <ActionButton
                  endpoint="/api/attendance-locks"
                  method="DELETE"
                  body={{ year, month }}
                  size="md"
                  confirmTitle="Mở khóa bảng công"
                  confirmMessage={`Bảng công tháng ${month}/${year} sẽ được mở khóa; dữ liệu chấm công của tháng này có thể bị chỉnh sửa trở lại.`}
                  confirmLabel="Mở khóa công"
                  tone="warning"
                >
                  Mở khóa công
                </ActionButton>
              ) : (
                <ActionButton
                  endpoint="/api/attendance-locks"
                  method="POST"
                  body={{ year, month }}
                  variant="danger"
                  size="md"
                  confirmTitle="Khóa bảng công"
                  confirmMessage={`Bảng công tháng ${month}/${year} sẽ được khóa. Sau khi khóa, không thể chấm công, chỉnh sửa hay giải trình cho tháng này.`}
                  confirmLabel="Khóa công"
                >
                  Khóa công tháng
                </ActionButton>
              ))}
            <ExportButtons
              endpoint="/api/exports/attendance_summary"
              params={{ year: String(year), month: String(month), department_id: departmentId ? String(departmentId) : undefined }}
            />
            <a href={exportHref} download className={buttonClass('secondary')} title="Bảng công chi tiết theo ngày">
              ⬇ CSV chi tiết
            </a>
          </>
        }
      />
      <Card flush>
        <FilterBar
          basePath="/attendance/summary"
          values={{ ...sp, year: String(year), month: String(month) }}
          fields={[
            { name: 'year', label: 'Năm', type: 'select', options: yearOptions() },
            { name: 'month', label: 'Tháng', type: 'select', options: monthOptions() },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
          ]}
        />
        <div className="flex flex-wrap gap-3 border-b border-slate-200 px-5 py-2 text-xs text-slate-500">
          <span>X: Có mặt</span>
          <span>M: Đi muộn</span>
          <span>S: Về sớm</span>
          <span>V: Vắng</span>
          <span>P: Nghỉ phép</span>
          <span>L: Nghỉ lễ</span>
          <span>CT: Công tác</span>
          <span>/2: Nửa công</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="sticky left-0 z-10 min-w-48 border-b border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold">Nhân viên</th>
                {grid.days.map((d) => {
                  const wd = isoWeekday(parseDate(d));
                  return (
                    <th key={d} className={`border-b border-slate-200 px-1 py-1 text-center font-medium ${wd > 5 ? 'bg-slate-100' : ''}`}>
                      <div>{Number(d.slice(8, 10))}</div>
                      <div className="text-[10px] font-normal">{WEEKDAY_SHORT[wd]}</div>
                    </th>
                  );
                })}
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">Công</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">Muộn</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">Phép</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">Vắng</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">OT (giờ)</th>
              </tr>
            </thead>
            <tbody>
              {grid.rows.length === 0 && (
                <tr>
                  <td colSpan={grid.days.length + 6} className="py-10 text-center text-slate-400">
                    Không có dữ liệu
                  </td>
                </tr>
              )}
              {grid.rows.map((row) => (
                <tr key={row.summary.employee_id} className="hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 border-b border-slate-100 bg-white px-3 py-1.5">
                    <div className="font-medium text-slate-700">{row.summary.employee_name}</div>
                    <div className="text-[11px] text-slate-400">
                      {row.summary.employee_code}
                      {row.summary.department_name ? ` · ${row.summary.department_name}` : ''}
                    </div>
                  </td>
                  {grid.days.map((d) => {
                    const c = row.cells[d];
                    const sym = c ? GRID_SYMBOLS[c.status] : '';
                    return (
                      <td
                        key={d}
                        title={c?.late_minutes ? `Muộn ${c.late_minutes} phút` : undefined}
                        className={`border-b border-slate-100 px-1 py-1.5 text-center font-medium ${c ? CELL_CLASSES[c.status] : ''}`}
                      >
                        {sym}
                        {c && c.value === 0.5 ? '/2' : ''}
                      </td>
                    );
                  })}
                  <td className="border-b border-slate-100 px-2 text-right font-semibold">{row.summary.work_days}</td>
                  <td className="border-b border-slate-100 px-2 text-right">
                    {row.summary.late_count ? `${row.summary.late_count} (${formatMinutes(row.summary.late_minutes)})` : '—'}
                  </td>
                  <td className="border-b border-slate-100 px-2 text-right">{row.summary.leave_days || '—'}</td>
                  <td className="border-b border-slate-100 px-2 text-right text-red-600">{row.summary.absent_days || '—'}</td>
                  <td className="border-b border-slate-100 px-2 text-right">{row.summary.overtime_hours || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
