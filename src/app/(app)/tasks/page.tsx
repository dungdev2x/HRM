import Link from 'next/link';
import { FilterBar, type FilterField } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { DueLabel, PersonAvatar, PriorityBadge, TaskStatusBadge, taskFormSections } from '@/components/tasks/TaskBits';
import { TaskBoard } from '@/components/tasks/TaskBoard';
import { requirePageAccess } from '@/lib/auth';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { parsePageSize } from '@/lib/page-size';
import { departmentOptions } from '@/services/lookup.service';
import { getTaskScope, listTaskBoard, listTasks, taskAssigneeOptions, type TaskFilter } from '@/services/task.service';
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUS_COLORS, TASK_STATUS_LABELS, TASK_STATUSES } from '@/types/task';

export const metadata = { title: 'Công việc' };

const MINE_OPTIONS = [
  { value: 'assigned', label: 'Việc tôi thực hiện' },
  { value: 'created', label: 'Việc tôi giao' },
  { value: 'overdue', label: 'Đang quá hạn' },
];

export default async function TasksPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('tasks');
  const sp = await searchParams;
  const view = sp.view === 'list' ? 'list' : 'board';
  const scope = await getTaskScope(user);
  const filter: TaskFilter = {
    search: sp.search,
    priority: sp.priority,
    status: view === 'list' ? sp.status : undefined,
    assignee_id: spNumber(sp.assignee_id),
    department_id: spNumber(sp.department_id),
    mine: sp.mine,
  };

  const [assignees, departments, board, list] = await Promise.all([
    taskAssigneeOptions(user),
    scope.kind === 'all' ? departmentOptions() : Promise.resolve([]),
    listTaskBoard(user, filter),
    view === 'list' ? listTasks(user, filter, spNumber(sp.page, 1)!, parsePageSize(sp.per_page)) : Promise.resolve(null),
  ]);

  const counts = Object.fromEntries(TASK_STATUSES.map((s) => [s, board.cards.filter((c) => c.status === s).length])) as Record<string, number>;
  const today = new Date().toISOString().slice(0, 10);
  const overdue = board.cards.filter((c) => c.status !== 'done' && c.due_date && c.due_date.slice(0, 10) < today).length;

  const fields: FilterField[] = [
    { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên công việc, người thực hiện' },
    { name: 'mine', label: 'Phạm vi', type: 'select', options: MINE_OPTIONS },
    { name: 'priority', label: 'Ưu tiên', type: 'select', options: TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABELS[p] })) },
  ];
  if (scope.kind !== 'self') fields.push({ name: 'assignee_id', label: 'Người thực hiện', type: 'select', options: assignees });
  if (departments.length) fields.push({ name: 'department_id', label: 'Phòng ban', type: 'select', options: departments });
  if (view === 'list') fields.push({ name: 'status', label: 'Trạng thái', type: 'select', options: TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] })) });

  const keep = Object.fromEntries(Object.entries(sp).filter(([k, v]) => k !== 'view' && k !== 'page' && v)) as Record<string, string>;
  const viewHref = (v: 'board' | 'list'): string => `/tasks?${new URLSearchParams({ ...keep, view: v }).toString()}`;
  const scopeText =
    scope.kind === 'all' ? 'Toàn bộ công việc trong công ty' : scope.kind === 'team' ? 'Công việc của bạn và nhân viên phòng / ban bạn quản lý' : 'Công việc bạn thực hiện hoặc đã giao';

  return (
    <>
      <PageHeader
        title="Công việc"
        description={scopeText}
        actions={
          <>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 ring-1 ring-slate-200" role="tablist" aria-label="Kiểu hiển thị" data-tour="task-view-toggle">
              {(
                [
                  ['board', 'Kanban', 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z'],
                  ['list', 'Danh sách', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'],
                ] as const
              ).map(([v, label, d]) => (
                <Link
                  key={v}
                  href={viewHref(v)}
                  role="tab"
                  aria-selected={view === v}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
                    <path d={d} />
                  </svg>
                  {label}
                </Link>
              ))}
            </div>
            <ModalForm
              triggerLabel="+ Thêm công việc"
              title="Thêm công việc"
              description="Giao việc cho bản thân hoặc nhân viên thuộc quyền quản lý"
              sections={taskFormSections(assignees)}
              initialValues={{ priority: 'medium', progress: 0 }}
              endpoint="/api/tasks"
              method="POST"
              redirectTo="/tasks/:id"
              submitLabel="Tạo công việc"
            />
          </>
        }
      />

      {/* Tom tat theo trang thai */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {TASK_STATUSES.map((s) => (
          <div key={s} className="card flex items-center gap-3 px-4 py-3">
            <span className="h-8 w-1 rounded-full" style={{ background: TASK_STATUS_COLORS[s] }} />
            <div>
              <p className="text-xs text-slate-500">{TASK_STATUS_LABELS[s]}</p>
              <p className="text-xl font-semibold text-slate-900 tabular-nums">{counts[s]}</p>
            </div>
          </div>
        ))}
        <Link href={`/tasks?${new URLSearchParams({ ...keep, view, mine: 'overdue' }).toString()}`} className="card flex items-center gap-3 px-4 py-3 hover:border-red-300">
          <span className="h-8 w-1 rounded-full bg-red-500" />
          <div>
            <p className="text-xs text-slate-500">Quá hạn</p>
            <p className={`text-xl font-semibold tabular-nums ${overdue ? 'text-red-600' : 'text-slate-900'}`}>{overdue}</p>
          </div>
        </Link>
      </div>

      <div className="card mb-4">
        <FilterBar fields={fields} values={sp} basePath="/tasks" hidden={{ view }} bare={false} />
      </div>

      {view === 'board' ? (
        <>
          <TaskBoard cards={board.cards} />
          {board.truncated && <p className="mt-2 text-xs text-slate-500">Đang hiển thị 500 công việc đầu tiên, hãy dùng bộ lọc để thu hẹp.</p>}
        </>
      ) : (
        list && (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Công việc</th>
                    <th>Người thực hiện</th>
                    <th>Trạng thái</th>
                    <th>Ưu tiên</th>
                    <th>Hạn</th>
                    <th className="w-40">Tiến độ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Không có công việc phù hợp
                      </td>
                    </tr>
                  )}
                  {list.items.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="max-w-md">
                        <Link href={`/tasks/${t.id}`} className="font-medium text-slate-800 hover:text-brand-700">
                          {t.title}
                        </Link>
                        <p className="text-xs text-slate-400">
                          #{t.id}
                          {t.reporter_name ? ` · giao bởi ${t.reporter_name}` : ''}
                          {Number(t.checklist_total) > 0 ? ` · checklist ${t.checklist_done}/${t.checklist_total}` : ''}
                        </p>
                      </td>
                      <td>
                        <span className="flex items-center gap-2">
                          <PersonAvatar name={t.assignee_name} url={t.assignee_avatar} size={26} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm text-slate-700">{t.assignee_name ?? 'Chưa giao'}</span>
                            {t.department_name && <span className="block truncate text-xs text-slate-400">{t.department_name}</span>}
                          </span>
                        </span>
                      </td>
                      <td>
                        <TaskStatusBadge status={t.status} />
                      </td>
                      <td>
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td>{t.due_date ? <DueLabel due={t.due_date} status={t.status} /> : <span className="text-slate-300">—</span>}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full" style={{ width: `${t.progress}%`, background: TASK_STATUS_COLORS[t.status] }} />
                          </div>
                          <span className="w-9 text-right text-xs text-slate-500 tabular-nums">{t.progress}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 px-4 py-3">
              <Pagination page={list.page} totalPages={list.totalPages} total={list.total} basePath="/tasks" searchParams={sp} />
            </div>
          </div>
        )
      )}
    </>
  );
}
