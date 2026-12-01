import { HBarChart } from '@/components/charts/HBarChart';
import { ActionButton } from '@/components/ui/ActionButton';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { ModalForm } from '@/components/ui/ModalForm';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { can } from '@/lib/permissions';
import {
  canSeeResults,
  getMyVote,
  getOrCreateCurrentCampaign,
  getReasons,
  getResults,
  listOpenCampaigns,
  listPastWinners,
  nomineeOptions,
} from '@/services/eom.service';
import { getPointsRules } from '@/services/points.service';
import { EOM_STATUS_LABELS, type EomCampaignWithStats, type EomResult } from '@/types/social';

export const metadata = { title: 'Nhân viên của tháng' };

function CloseButton({ campaign, results }: { campaign: EomCampaignWithStats; results: EomResult[] }) {
  return (
    <ModalForm
      triggerLabel={`Kết thúc tháng ${campaign.month}/${campaign.year}`}
      triggerVariant="success"
      title={`Công bố Nhân viên của tháng ${campaign.month}/${campaign.year}`}
      description="Để trống người thắng = chọn người nhiều phiếu nhất (hòa: ai đạt số phiếu sớm hơn). Bài vinh danh sẽ được ghim lên Bảng tin và người thắng được cộng điểm thưởng."
      size="md"
      endpoint={`/api/eom/campaigns/${campaign.id}/close`}
      method="POST"
      submitLabel="Công bố"
      sections={[
        {
          fields: [
            {
              name: 'winner_employee_id',
              label: 'Người thắng (tùy chọn)',
              type: 'select',
              colSpan: 2,
              options: results.map((r) => ({ value: r.employee_id, label: `${r.full_name} — ${r.votes} phiếu` })),
              placeholder: results.length ? 'Theo kết quả bình chọn' : 'Chưa có phiếu nào',
            },
            { name: 'winner_reason', label: 'Lời vinh danh', type: 'textarea', rows: 3, placeholder: 'Ví dụ: Dẫn dắt dự án X về đích sớm 2 tuần...' },
          ],
        },
      ]}
    />
  );
}

export default async function EmployeeOfMonthPage() {
  const user = await requirePageAccess('social');
  const canManage = can(user.role, 'social', 'manage');
  const campaign = await getOrCreateCurrentCampaign();
  const [myVote, options, seeResults, winners, openCampaigns, rules] = await Promise.all([
    getMyVote(campaign.id, user.id),
    nomineeOptions(user),
    canSeeResults(user, campaign),
    listPastWinners(12),
    canManage ? listOpenCampaigns() : Promise.resolve([] as EomCampaignWithStats[]),
    getPointsRules(),
  ]);
  const results = seeResults ? await getResults(campaign.id) : [];
  const topReasons = await Promise.all(results.slice(0, 3).map(async (r) => ({ ...r, reasons: await getReasons(campaign.id, r.employee_id) })));
  const olderOpen = openCampaigns.filter((c) => c.id !== campaign.id);

  return (
    <>
      <PageHeader
        title="Nhân viên của tháng"
        description={`Bình chọn đồng nghiệp có đóng góp nổi bật. Người thắng được vinh danh trên Bảng tin và nhận ${rules.employee_of_month.toLocaleString('vi-VN')} điểm thưởng.`}
        actions={canManage && campaign.status !== 'closed' && <CloseButton campaign={campaign} results={results} />}
      />

      {canManage && olderOpen.length > 0 && (
        <Card title="Đợt bình chọn chưa kết thúc" className="mb-6">
          <ul className="space-y-2 text-sm">
            {olderOpen.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Tháng {c.month}/{c.year} · {c.vote_count} phiếu
                </span>
                <CloseButton campaign={c} results={[]} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title={`Bình chọn tháng ${campaign.month}/${campaign.year}`}
            actions={
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <Badge tone={campaign.status === 'closed' ? 'gray' : 'green'}>{EOM_STATUS_LABELS[campaign.status]}</Badge>
                {campaign.vote_count} phiếu
              </span>
            }
          >
            <div data-tour="eom-vote">
              {campaign.status === 'closed' ? (
                <p className="text-sm text-slate-600">
                  Đợt bình chọn đã kết thúc.{' '}
                  {campaign.winner_name ? (
                    <>
                      Nhân viên của tháng: <strong>{campaign.winner_name}</strong>
                    </>
                  ) : (
                    'Không có người thắng.'
                  )}
                </p>
              ) : !user.employee_id && options.length === 0 ? (
                <p className="text-sm text-slate-500">Không có đồng nghiệp nào để bình chọn.</p>
              ) : (
                <>
                  {myVote && (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                      <span>
                        Bạn đã bình chọn <strong>{myVote.nominee_name}</strong> lúc {formatDateTime(myVote.created_at)}. Bạn có thể đổi phiếu trước khi đợt kết thúc.
                      </span>
                      <ActionButton endpoint={`/api/eom/campaigns/${campaign.id}/vote`} method="DELETE" confirmMessage="Rút phiếu bình chọn?">
                        Rút phiếu
                      </ActionButton>
                    </div>
                  )}
                  <EntityForm
                    endpoint={`/api/eom/campaigns/${campaign.id}/vote`}
                    method="POST"
                    submitLabel={myVote ? 'Đổi phiếu' : 'Gửi bình chọn'}
                    initialValues={myVote ? { nominee_employee_id: myVote.nominee_employee_id, reason: myVote.reason } : {}}
                    sections={[
                      {
                        fields: [
                          { name: 'nominee_employee_id', label: 'Đồng nghiệp bạn bình chọn', type: 'select', required: true, options, colSpan: 2 },
                          {
                            name: 'reason',
                            label: 'Vì sao bạn bình chọn?',
                            type: 'textarea',
                            required: true,
                            rows: 3,
                            placeholder: 'Một đóng góp cụ thể khiến bạn ấn tượng trong tháng này...',
                          },
                        ],
                      },
                    ]}
                  />
                  <p className="mt-3 text-xs text-slate-500">Mỗi người một phiếu, không tự bình chọn cho mình. Người bình chọn được giữ ẩn danh.</p>
                </>
              )}
            </div>
          </Card>

          <Card title="Kết quả bình chọn">
            {!seeResults ? (
              <p className="text-sm text-slate-500">Kết quả sẽ được công bố khi đợt bình chọn kết thúc.</p>
            ) : results.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có phiếu bình chọn.</p>
            ) : (
              <div className="space-y-5">
                <HBarChart data={results.map((r) => ({ label: r.full_name, value: r.votes }))} valueLabel="Số phiếu" />
                <div className="grid gap-3 md:grid-cols-3">
                  {topReasons.map((r, i) => (
                    <div key={r.employee_id} className="rounded-lg border border-slate-200 p-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {['🥇', '🥈', '🥉'][i]} {r.full_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {r.department_name ?? '—'} · {r.votes} phiếu
                      </p>
                      <ul className="mt-2 space-y-1 text-xs text-slate-600">
                        {r.reasons.slice(0, 3).map((reason, j) => (
                          <li key={j} className="italic">
                            “{reason}”
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>

        <Card title="🏆 Bảng vinh danh">
          {winners.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có Nhân viên của tháng nào.</p>
          ) : (
            <ul className="space-y-3" data-tour="eom-hall-of-fame">
              {winners.map((w) => (
                <li key={w.id} className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-lg" aria-hidden="true">
                    🏆
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-slate-900">{w.winner_name}</span>
                    <span className="block truncate text-xs text-slate-500">
                      Tháng {w.month}/{w.year}
                      {w.winner_department ? ` · ${w.winner_department}` : ''}
                    </span>
                    {w.winner_reason && <span className="block text-xs text-slate-600 italic">“{w.winner_reason}”</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
