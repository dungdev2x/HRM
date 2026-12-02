import { LineChart } from '@/components/charts/LineChart';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/permissions';
import {
  getBalance,
  getPointsRules,
  leaderboard,
  listHistory,
  listRedemptions,
  listRewardItems,
  maybeSyncAutomaticPoints,
  monthlyEarned,
} from '@/services/points.service';
import { POINT_SOURCE_LABELS, REDEMPTION_STATUS_LABELS, type LeaderboardRow } from '@/types/points';

export const metadata = { title: 'Điểm thưởng & đổi quà' };

const MEDALS = ['🥇', '🥈', '🥉'];
const nf = (v: number): string => v.toLocaleString('vi-VN');

function Leaderboard({ rows, myId }: { rows: LeaderboardRow[]; myId: number | null }) {
  if (rows.length === 0) return <p className="text-sm text-slate-400">Chưa có dữ liệu.</p>;
  return (
    <ol className="space-y-1.5 text-sm">
      {rows.map((r, i) => (
        <li
          key={r.employee_id}
          className={`flex items-center gap-2 rounded-md px-2 py-1 ${r.employee_id === myId ? 'bg-brand-50 font-medium text-brand-700' : ''}`}
        >
          <span className="w-6 text-center" aria-label={`Hạng ${i + 1}`}>
            {MEDALS[i] ?? <span className="text-xs text-slate-400">{i + 1}</span>}
          </span>
          <span className="min-w-0 flex-1 truncate">
            {r.full_name}
            {r.department_name && <span className="ml-1 text-xs text-slate-400">{r.department_name}</span>}
          </span>
          <span className="font-semibold text-slate-900 tabular-nums">{nf(r.points)}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function PointsPage() {
  const user = await requirePageAccess('points');
  const canManage = can(user.role, 'points', 'manage');
  await maybeSyncAutomaticPoints();
  const empId = user.employee_id;
  const [balance, history, series, rules, items, redemptions, boardMonth, boardAll] = await Promise.all([
    empId ? getBalance(empId) : Promise.resolve(0),
    empId ? listHistory(empId, 50) : Promise.resolve([]),
    empId ? monthlyEarned(empId, 6) : Promise.resolve([]),
    getPointsRules(),
    listRewardItems(true),
    empId ? listRedemptions({ employeeId: empId }) : Promise.resolve([]),
    leaderboard('month', 10),
    leaderboard('all', 10),
  ]);
  const earnedThisMonth = series.length ? series[series.length - 1].points : 0;
  const rank = empId ? boardMonth.findIndex((r) => r.employee_id === empId) + 1 : 0;

  const earnRules: [string, string][] = [
    [`+${rules.on_time_day}`, 'mỗi ngày đi làm đúng giờ'],
    [`+${rules.streak_bonus}`, `khi đúng giờ ${rules.streak_bonus_days} ngày làm việc liên tiếp`],
    [`+${rules.kudos_received}`, 'mỗi lời ghi nhận nhận được từ đồng nghiệp'],
    [`+${rules.training_completed}`, 'khi hoàn thành một khóa đào tạo'],
    [`+${rules.employee_of_month}`, 'khi được bình chọn Nhân viên của tháng'],
  ];

  return (
    <>
      <PageHeader
        title="Điểm thưởng & đổi quà"
        description="Tích điểm từ đi làm đúng giờ, được ghi nhận, hoàn thành đào tạo... và đổi lấy quà tặng"
        actions={
          canManage && (
            <LinkButton href="/points/manage" variant="secondary">
              Quản lý điểm & quà
            </LinkButton>
          )
        }
      />
      {!empId && (
        <Card className="mb-6">
          <p className="text-sm text-slate-500">Tài khoản chưa liên kết hồ sơ nhân viên nên chưa thể tích điểm và đổi quà.</p>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card p-5" data-tour="points-balance">
              <p className="text-xs font-medium text-slate-500">Số dư điểm</p>
              <p className="mt-1 text-4xl font-bold text-brand-700 tabular-nums">{nf(balance)}</p>
              <p className="mt-1 text-xs text-slate-500">điểm có thể đổi quà</p>
            </div>
            <div className="card p-5">
              <p className="text-xs font-medium text-slate-500">Kiếm được tháng này</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">+{nf(earnedThisMonth)}</p>
            </div>
            <div className="card p-5">
              <p className="text-xs font-medium text-slate-500">Xếp hạng tháng này</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{rank > 0 ? `${MEDALS[rank - 1] ?? ''} #${rank}` : '—'}</p>
            </div>
          </div>

          {empId && (
            <Card title="Điểm kiếm được 6 tháng gần nhất">
              <LineChart
                categories={series.map((s) => `T${Number(s.month.slice(5))}/${s.month.slice(2, 4)}`)}
                series={[{ name: 'Điểm kiếm được', values: series.map((s) => s.points) }]}
                area
                height={200}
              />
            </Card>
          )}

          <Card title="Đổi quà" flush>
            <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3" data-tour="points-store">
              {items.length === 0 && <p className="text-sm text-slate-400">Chưa có quà nào trong danh mục.</p>}
              {items.map((it) => {
                const outOfStock = it.stock !== null && it.stock <= 0;
                const enough = balance >= it.points_cost;
                return (
                  <div key={it.id} className="flex flex-col rounded-lg border border-slate-200 p-4">
                    {it.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.image_url} alt={it.name} className="mb-3 h-28 w-full rounded-md object-cover" />
                    ) : (
                      <div className="mb-3 flex h-28 items-center justify-center rounded-md bg-slate-50 text-4xl" aria-hidden="true">
                        🎁
                      </div>
                    )}
                    <p className="font-semibold text-slate-900">{it.name}</p>
                    {it.description && <p className="mt-1 flex-1 text-xs text-slate-500">{it.description}</p>}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="font-semibold text-brand-700 tabular-nums">{nf(it.points_cost)} điểm</span>
                      <span className="text-xs text-slate-400">{it.stock === null ? 'Không giới hạn' : `Còn ${it.stock}`}</span>
                    </div>
                    {empId &&
                      (outOfStock || !enough ? (
                        <span className="mt-3 rounded-md bg-slate-100 py-1.5 text-center text-xs text-slate-500">
                          {outOfStock ? 'Đã hết quà' : `Còn thiếu ${nf(it.points_cost - balance)} điểm`}
                        </span>
                      ) : (
                        <div className="mt-3">
                          <ActionButton
                            endpoint="/api/points/redeem"
                            body={{ reward_item_id: it.id }}
                            variant="primary"
                            confirmTitle="Đổi quà"
                            confirmMessage={`Bạn sẽ dùng ${nf(it.points_cost)} điểm để đổi “${it.name}”. Yêu cầu sẽ được gửi tới bộ phận phụ trách để xử lý.`}
                            confirmLabel="Đổi quà"
                          >
                            Đổi quà
                          </ActionButton>
                        </div>
                      ))}
                  </div>
                );
              })}
            </div>
          </Card>

          {empId && (
            <Card title={`Yêu cầu đổi quà của tôi (${redemptions.length})`} flush>
              <DataTable
                rows={redemptions}
                rowKey={(r) => r.id}
                emptyText="Bạn chưa đổi quà nào"
                columns={[
                  { key: 'created_at', header: 'Thời gian', render: (r) => formatDateTime(r.created_at) },
                  { key: 'item_name', header: 'Quà' },
                  { key: 'points_cost', header: 'Điểm', align: 'right', render: (r) => nf(r.points_cost) },
                  { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={REDEMPTION_STATUS_LABELS} /> },
                  { key: 'note', header: 'Ghi chú' },
                  {
                    key: 'actions',
                    header: '',
                    align: 'right',
                    render: (r) =>
                      r.status === 'pending' ? (
                        <ActionMenu
                          items={[
                            {
                              kind: 'action',
                              label: 'Hủy yêu cầu',
                              icon: 'close',
                              danger: true,
                              endpoint: `/api/points/redemptions/${r.id}`,
                              method: 'DELETE',
                              confirmTitle: 'Hủy yêu cầu đổi quà',
                              confirmMessage: `Yêu cầu đổi “${r.item_name}” sẽ bị hủy và ${nf(r.points_cost)} điểm được hoàn lại vào tài khoản của bạn.`,
                              confirmLabel: 'Hủy yêu cầu',
                            },
                          ]}
                        />
                      ) : null,
                  },
                ]}
              />
            </Card>
          )}

          {empId && (
            <Card title="Lịch sử điểm" flush>
              <DataTable
                rows={history}
                rowKey={(r) => r.id}
                emptyText="Chưa có giao dịch điểm"
                columns={[
                  { key: 'created_at', header: 'Thời gian', render: (r) => formatDateTime(r.created_at) },
                  { key: 'source_type', header: 'Nguồn', render: (r) => POINT_SOURCE_LABELS[r.source_type] },
                  { key: 'reason', header: 'Nội dung' },
                  {
                    key: 'points',
                    header: 'Điểm',
                    align: 'right',
                    render: (r) => (
                      <span className={`font-semibold tabular-nums ${r.points > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {r.points > 0 ? '+' : ''}
                        {nf(r.points)}
                      </span>
                    ),
                  },
                ]}
              />
            </Card>
          )}
        </div>

        <aside className="space-y-6">
          <Card title="Cách kiếm điểm">
            <ul className="space-y-2 text-sm">
              {earnRules.map(([p, text]) => (
                <li key={text} className="flex gap-2">
                  <span className="w-12 shrink-0 text-right font-semibold text-emerald-700 tabular-nums">{p}</span>
                  <span className="text-slate-600">{text}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="🏅 Bảng xếp hạng tháng này">
            <div data-tour="points-leaderboard">
              <Leaderboard rows={boardMonth} myId={empId} />
            </div>
          </Card>
          <Card title="Bảng xếp hạng mọi thời điểm">
            <Leaderboard rows={boardAll} myId={empId} />
          </Card>
        </aside>
      </div>
    </>
  );
}
