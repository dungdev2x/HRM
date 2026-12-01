import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatNumber, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getLeaveCalendar, type CalendarEntry } from '@/services/leave-calendar.service';
import { departmentOptions } from '@/services/lookup.service';

export const metadata = { title: 'Lịch nghỉ' };

const WEEKDAY_SHORT = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function Cell({ entries }: { entries: CalendarEntry[] }) {
  const e = entries[0];
  const title = entries.map((x) => `${x.label}${x.half ? ' (nửa ngày)' : ''} · ${x.status === 'pending' ? 'chờ duyệt' : 'đã duyệt'}`).join('\n');
  const pending = e.status === 'pending';
  return (
    <Link
      href={e.link}
      title={title}
      className="flex h-6 w-full items-center justify-center rounded-sm text-[10px] font-semibold"
      style={
        pending
          ? { border: `1.5px dashed ${e.color}`, color: e.color, background: `${e.color}14` }
          : { background: e.color, color: '#fff' }
      }
    >
      {e.kind === 'trip' ? '✈' : e.half ? '½' : ''}
      {entries.length > 1 ? '+' : ''}
    </Link>
  );
}

export default async function LeaveCalendarPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('leave');
  const sp = await searchParams;
  const today = todayString();
  const [y, m] = (sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7)).split('-').map(Number);
  const showDept = can(user.role, 'leave', 'manage') || can(user.role, 'leave', 'view_all');
  const [cal, departments] = await Promise.all([
    getLeaveCalendar(user, y, m, spNumber(sp.department_id)),
    showDept ? departmentOptions() : Promise.resolve([]),
  ]);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const filters: FilterField[] = [{ name: 'month', label: 'Tháng', type: 'month' }];
  if (showDept) filters.push({ name: 'department_id', label: 'Phòng ban', type: 'select', options: departments });
  const qs = (month: string): string => `/leave/calendar?month=${month}${sp.department_id ? `&department_id=${sp.department_id}` : ''}`;

  return (
    <>
      <PageHeader
        title={`Lịch nghỉ tháng ${m}/${y}`}
        description="Ai nghỉ phép, đi công tác ngày nào. Ô viền nét đứt = đơn đang chờ duyệt."
        actions={
          <>
            <Link href={qs(prev)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
              ‹ Tháng trước
            </Link>
            <Link href={qs(next)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
              Tháng sau ›
            </Link>
          </>
        }
      />
      <Card flush>
        <FilterBar basePath="/leave/calendar" values={{ ...sp, month: sp.month ?? today.slice(0, 7) }} fields={filters} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-5 py-2 text-xs text-slate-600" data-tour="leave-calendar-legend">
          {cal.legend.map((l) => (
            <span key={l.label} className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-dashed border-slate-500" /> Chờ duyệt
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-violet-100" /> Ngày lễ
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-slate-100" /> Cuối tuần
          </span>
          <span>½ = nửa ngày · ✈ = công tác</span>
        </div>
        <div className="overflow-x-auto" data-tour="leave-calendar-grid">
          <table className="min-w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-48 border-b border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-500">
                  Nhân viên
                </th>
                {cal.days.map((d) => (
                  <th
                    key={d.date}
                    title={d.holiday ?? undefined}
                    className={`w-8 min-w-8 border-b border-slate-200 px-0.5 py-1 text-center font-medium ${
                      d.holiday ? 'bg-violet-50 text-violet-700' : d.is_weekend ? 'bg-slate-100 text-slate-400' : 'bg-slate-50 text-slate-500'
                    } ${d.date === today ? 'ring-2 ring-brand-500 ring-inset' : ''}`}
                  >
                    <div>{d.day}</div>
                    <div className="text-[9px] font-normal">{WEEKDAY_SHORT[d.weekday]}</div>
                  </th>
                ))}
                <th className="border-b border-slate-200 bg-slate-50 px-2 py-2 text-right font-semibold text-slate-500">Nghỉ</th>
              </tr>
            </thead>
            <tbody>
              {cal.rows.length === 0 && (
                <tr>
                  <td colSpan={cal.days.length + 2} className="py-10 text-center text-slate-400">
                    Không có nhân viên
                  </td>
                </tr>
              )}
              {cal.rows.map((r) => (
                <tr key={r.employee_id} className={r.employee_id === user.employee_id ? 'bg-brand-50/40' : ''}>
                  <td className="sticky left-0 z-10 border-b border-slate-100 bg-white px-3 py-1.5">
                    <div className="font-medium text-slate-800">{r.full_name}</div>
                    <div className="text-[10px] text-slate-400">
                      {r.employee_code}
                      {r.department_name ? ` · ${r.department_name}` : ''}
                    </div>
                  </td>
                  {cal.days.map((d) => (
                    <td
                      key={d.date}
                      className={`border-b border-slate-100 px-0.5 py-1 ${d.holiday ? 'bg-violet-50' : d.is_weekend ? 'bg-slate-100' : ''}`}
                    >
                      {r.cells[d.date] && <Cell entries={r.cells[d.date]} />}
                    </td>
                  ))}
                  <td className="border-b border-slate-100 px-2 text-right font-medium text-slate-700 tabular-nums">
                    {r.approved_leave_days ? formatNumber(r.approved_leave_days) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
