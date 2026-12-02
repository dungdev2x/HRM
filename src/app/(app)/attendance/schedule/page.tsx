import { LinkButton } from '@/components/ui/Button';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { departmentOptions } from '@/services/lookup.service';
import { addDaysISO, getWeekSchedule, weekStartOf } from '@/services/shift-schedule.service';
import { ScheduleBoard } from './ScheduleBoard';

export const metadata = { title: 'Lịch ca' };

export default async function ShiftSchedulePage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('shifts');
  const sp = await searchParams;
  const week = weekStartOf(sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : todayString());
  const [schedule, departments] = await Promise.all([
    getWeekSchedule(user, { week, department_id: spNumber(sp.department_id), search: sp.search }),
    departmentOptions(),
  ]);
  const canEdit = can(user.role, 'shifts', 'manage');
  const qs = (w: string): string => {
    const p = new URLSearchParams();
    p.set('week', w);
    if (sp.department_id) p.set('department_id', sp.department_id);
    if (sp.search) p.set('search', sp.search);
    return `/attendance/schedule?${p.toString()}`;
  };
  const thisWeek = weekStartOf(todayString());

  return (
    <>
      <PageHeader
        title="Lịch ca theo tuần"
        description={`Tuần ${formatDate(schedule.days[0])} – ${formatDate(schedule.days[6])}${schedule.locked_days.length ? ' · có ngày thuộc tháng đã khóa công' : ''}`}
        actions={
          <>
            <LinkButton href={qs(addDaysISO(week, -7))} variant="secondary">
              ‹ Tuần trước
            </LinkButton>
            {week !== thisWeek && (
              <LinkButton href={qs(thisWeek)} variant="secondary">
                Tuần này
              </LinkButton>
            )}
            <LinkButton href={qs(addDaysISO(week, 7))} variant="secondary">
              Tuần sau ›
            </LinkButton>
          </>
        }
      />
      <div className="card mb-4">
        <FilterBar
          basePath="/attendance/schedule"
          hidden={{ week }}
          values={sp}
          fields={[
            { name: 'search', label: 'Tìm nhân viên', type: 'search', placeholder: 'Tên hoặc mã nhân viên' },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
          ]}
        />
      </div>
      <ScheduleBoard schedule={schedule} canEdit={canEdit} filter={{ department_id: sp.department_id, search: sp.search }} />
    </>
  );
}
