import Link from 'next/link';
import { TaskBoard } from '@/components/tasks/TaskBoard';
import { EmptyState } from '@/components/ui/misc';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getEmployeeForUser } from '@/services/employee.service';
import { canViewEmployeeTasks, listTaskBoard, taskCountsForEmployee } from '@/services/task.service';
import { TASK_STATUS_COLORS, TASK_STATUS_LABELS, TASK_STATUSES } from '@/types/task';
import { EmployeeHeader } from '../EmployeeHeader';

export const metadata = { title: 'Công việc của nhân viên' };

/**
 * Tab "Cong viec" trong ho so nhan vien.
 * Duoc xem: quan tri (tat ca), truong phong / truong ban (nhan vien thuoc phong), chinh nhan vien do.
 */
export default async function EmployeeTasksPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('employees');
  const { id } = await params;
  const e = await findOr404(getEmployeeForUser(Number(id), user));
  const canManage = can(user.role, 'employees', 'manage');
  const allowed = can(user.role, 'tasks', 'view') && (await canViewEmployeeTasks(user, e.id));

  if (!allowed) {
    return (
      <>
        <EmployeeHeader employee={e} active="tasks" canManage={canManage} />
        <div className="card p-8">
          <EmptyState
            title="Bạn không xem được công việc của nhân viên này"
            description="Công việc chỉ hiển thị với chính nhân viên, trưởng phòng / trưởng ban quản lý nhân viên và quản trị hệ thống."
          />
        </div>
      </>
    );
  }

  const [counts, board] = await Promise.all([taskCountsForEmployee(user, e.id), listTaskBoard(user, { assignee_id: e.id })]);
  const total = TASK_STATUSES.reduce((s, k) => s + counts[k], 0);
  const doneRate = total ? Math.round((counts.done * 100) / total) : 0;

  return (
    <>
      <EmployeeHeader employee={e} active="tasks" canManage={canManage} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-6">
        <div className="card col-span-2 flex items-center gap-4 px-4 py-3">
          <div
            className="grid h-14 w-14 shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(#10b981 ${doneRate * 3.6}deg, var(--color-slate-100) 0deg)` }}
            role="img"
            aria-label={`Tỉ lệ hoàn thành ${doneRate}%`}
          >
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-xs font-semibold text-slate-900">{doneRate}%</span>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-800">{total} công việc được giao</p>
            <p className="text-xs text-slate-500">
              {counts.overdue > 0 ? <span className="font-medium text-red-600">{counts.overdue} việc quá hạn</span> : 'Không có việc quá hạn'}
            </p>
          </div>
        </div>
        {TASK_STATUSES.map((s) => (
          <div key={s} className="card flex items-center gap-3 px-4 py-3">
            <span className="h-8 w-1 rounded-full" style={{ background: TASK_STATUS_COLORS[s] }} />
            <div>
              <p className="text-xs text-slate-500">{TASK_STATUS_LABELS[s]}</p>
              <p className="text-xl font-semibold text-slate-900 tabular-nums">{counts[s]}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mb-3 flex justify-end">
        <Link href={`/tasks?view=list&assignee_id=${e.id}`} className="text-sm font-medium text-brand-700 hover:underline">
          Xem dạng danh sách →
        </Link>
      </div>
      <TaskBoard cards={board.cards} showAssignee={false} />
    </>
  );
}
