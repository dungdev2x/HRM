import { HBarChart } from '@/components/charts/HBarChart';
import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { todayString } from '@/lib/format';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { can } from '@/lib/permissions';
import { getKudosLeaderboard, getKudosTagStats, listKudos } from '@/services/kudos.service';
import { departmentOptions, employeeOptions } from '@/services/lookup.service';
import { toOptions } from '@/types/common';
import { KUDOS_TAG_ICONS, KUDOS_TAG_LABELS, type KudosTag } from '@/types/engagement';
import { KudosCard } from './KudosCard';

export const metadata = { title: 'Ghi nhận đồng nghiệp' };

export default async function KudosPage({ searchParams }: { searchParams: PageSearchParams }) {
  const user = await requirePageAccess('engagement');
  const sp = await searchParams;
  const today = todayString();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const [feed, leaderboard, tagStats, departments, colleagues] = await Promise.all([
    listKudos(user, { tag: sp.tag, department_id: spNumber(sp.department_id) }),
    getKudosLeaderboard(year, month),
    getKudosTagStats(year, month),
    departmentOptions(),
    employeeOptions(),
  ]);
  const canModerate = can(user.role, 'engagement', 'manage');
  const tagOptions = toOptions(KUDOS_TAG_LABELS).map((o) => ({ value: o.value, label: `${KUDOS_TAG_ICONS[o.value as KudosTag]} ${o.label}` }));

  return (
    <>
      <PageHeader
        title="Ghi nhận đồng nghiệp"
        description="Gửi lời cảm ơn, ghi nhận đóng góp của đồng nghiệp theo các giá trị cốt lõi của công ty"
        actions={
          user.employee_id && (
            <span data-tour="kudos-create">
              <ModalForm
                triggerLabel="💐 Gửi lời cảm ơn"
                title="Gửi lời cảm ơn"
                description="Người nhận sẽ nhận được thông báo. Lời cảm ơn công khai sẽ hiện trên bảng tin."
                size="md"
                endpoint="/api/kudos"
                method="POST"
                submitLabel="Gửi"
                initialValues={{ value_tag: 'helpful', is_public: true }}
                sections={[
                  {
                    fields: [
                      {
                        name: 'to_employee_id',
                        label: 'Gửi tới',
                        type: 'select',
                        required: true,
                        options: colleagues.filter((c) => c.value !== user.employee_id),
                        colSpan: 2,
                      },
                      { name: 'value_tag', label: 'Giá trị được ghi nhận', type: 'select', required: true, options: tagOptions, colSpan: 2 },
                      { name: 'message', label: 'Lời cảm ơn', type: 'textarea', required: true, rows: 4, placeholder: 'Cảm ơn bạn đã...' },
                      { name: 'is_public', label: 'Hiển thị công khai trên bảng tin', type: 'checkbox' },
                    ],
                  },
                ]}
              />
            </span>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card flush>
            <FilterBar
              basePath="/engagement"
              values={sp}
              fields={[
                { name: 'tag', label: 'Giá trị', type: 'select', options: tagOptions },
                { name: 'department_id', label: 'Phòng ban người nhận', type: 'select', options: departments },
              ]}
            />
          </Card>
          <div className="space-y-4" data-tour="kudos-feed">
            {feed.length === 0 ? (
              <p className="card p-10 text-center text-sm text-slate-400">Chưa có lời cảm ơn nào. Hãy là người đầu tiên!</p>
            ) : (
              feed.map((k) => (
                <KudosCard key={k.id} kudos={k} canDelete={canModerate || k.from_employee_id === user.employee_id} />
              ))
            )}
          </div>
        </div>
        <div className="space-y-6">
          <Card title={`Được ghi nhận nhiều nhất tháng ${month}`}>
            {leaderboard.length === 0 ? (
              <p className="text-sm text-slate-400">Chưa có dữ liệu tháng này</p>
            ) : (
              <ol className="space-y-2 text-sm" data-tour="kudos-leaderboard">
                {leaderboard.map((r, i) => (
                  <li key={r.employee_id} className="flex items-center gap-3">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        i === 0 ? 'bg-amber-100 text-amber-800' : i === 1 ? 'bg-slate-200 text-slate-700' : i === 2 ? 'bg-orange-100 text-orange-800' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800">{r.full_name}</span>
                      <span className="block truncate text-xs text-slate-400">{r.department_name}</span>
                    </span>
                    <span className="text-sm font-semibold text-slate-700 tabular-nums">{r.total}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title={`Giá trị được ghi nhận tháng ${month}`}>
            <HBarChart
              data={tagStats.map((t) => ({ label: KUDOS_TAG_LABELS[t.tag as KudosTag] ?? t.tag, value: t.total }))}
              valueLabel="Lời cảm ơn"
            />
          </Card>
        </div>
      </div>
    </>
  );
}
