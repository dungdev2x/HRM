import Link from 'next/link';
import { LineChart } from '@/components/charts/LineChart';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { ProgressBar } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { canManageSurveys, getEnpsTrend, listSurveys } from '@/services/survey.service';
import { SURVEY_STATUS_LABELS, SURVEY_TYPE_LABELS, type SurveyWithStats } from '@/types/engagement';

export const metadata = { title: 'Khảo sát' };

function period(s: SurveyWithStats): string {
  if (!s.start_date && !s.end_date) return '—';
  return `${formatDate(s.start_date)} → ${s.end_date ? formatDate(s.end_date) : 'không thời hạn'}`;
}

export default async function SurveysPage() {
  const user = await requirePageAccess('engagement');
  const manage = canManageSurveys(user);
  const [surveys, trend] = await Promise.all([listSurveys(user), manage ? getEnpsTrend() : Promise.resolve([])]);

  if (!manage) {
    const open = surveys.filter((s) => s.status === 'open');
    const closed = surveys.filter((s) => s.status === 'closed');
    return (
      <>
        <PageHeader title="Khảo sát" description="Ý kiến của bạn giúp công ty cải thiện môi trường làm việc. Khảo sát ẩn danh không gắn câu trả lời với tên bạn." />
        <div className="space-y-6">
          <Card title={`Đang mở (${open.length})`} flush>
            {open.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">Hiện không có khảo sát nào đang mở</p>
            ) : (
              <ul className="divide-y divide-slate-100" data-tour="surveys-open">
                {open.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900">{s.title}</p>
                      <p className="text-xs text-slate-500">
                        {s.question_count} câu hỏi · {period(s)} {s.is_anonymous && <Badge tone="purple">Ẩn danh</Badge>}
                      </p>
                    </div>
                    {s.answered ? (
                      <Badge tone="green">Đã trả lời</Badge>
                    ) : (
                      <LinkButton href={`/engagement/surveys/${s.id}`} size="sm">
                        Trả lời
                      </LinkButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {closed.length > 0 && (
            <Card title="Đã đóng" flush>
              <ul className="divide-y divide-slate-100">
                {closed.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span className="text-slate-700">{s.title}</span>
                    <span className="text-xs text-slate-400">{s.answered ? 'Bạn đã tham gia' : 'Bạn chưa tham gia'}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Khảo sát"
        description="Tạo khảo sát eNPS / khảo sát nhanh, theo dõi tỷ lệ tham gia và kết quả"
        actions={
          <span data-tour="surveys-create">
            <LinkButton href="/engagement/surveys/new">+ Tạo khảo sát</LinkButton>
          </span>
        }
      />
      <div className="space-y-6">
        {trend.length > 0 && (
          <Card title="Xu hướng eNPS qua các đợt khảo sát">
            <LineChart
              categories={trend.map((t) => formatDate(t.date))}
              tooltipTitles={trend.map((t) => `${t.title} · ${t.responses} phản hồi`)}
              series={[{ name: 'eNPS', values: trend.map((t) => t.score) }]}
              height={200}
            />
            <p className="mt-2 text-xs text-slate-500">eNPS = % người chấm 9–10 trừ % người chấm 0–6, thang từ −100 đến 100.</p>
          </Card>
        )}
        <Card flush title={`Danh sách khảo sát (${surveys.length})`}>
          <DataTable
            rows={surveys}
            rowKey={(s) => s.id}
            emptyText="Chưa có khảo sát nào"
            columns={[
              {
                key: 'title',
                header: 'Khảo sát',
                render: (s) => (
                  <div>
                    <Link href={`/engagement/surveys/${s.id}`} className="font-medium text-brand-700 hover:underline">
                      {s.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {SURVEY_TYPE_LABELS[s.survey_type]} · {s.question_count} câu · {s.target_department_name ?? 'Toàn công ty'}
                      {s.is_anonymous ? ' · Ẩn danh' : ''}
                    </p>
                  </div>
                ),
              },
              { key: 'period', header: 'Thời gian', render: (s) => period(s) },
              { key: 'status', header: 'Trạng thái', render: (s) => <StatusBadge value={s.status} labels={SURVEY_STATUS_LABELS} tones={{ open: 'green', draft: 'gray', closed: 'blue' }} /> },
              {
                key: 'rate',
                header: 'Tham gia',
                render: (s) => (
                  <div className="w-40">
                    <ProgressBar value={s.target_count ? (s.response_count / s.target_count) * 100 : 0} />
                    <p className="text-xs text-slate-500">
                      {s.response_count}/{s.target_count} người
                    </p>
                  </div>
                ),
              },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (s) => (
                  <div className="flex justify-end gap-1">
                    {s.response_count > 0 && (
                      <LinkButton href={`/engagement/surveys/${s.id}/results`} variant="secondary" size="sm">
                        Kết quả
                      </LinkButton>
                    )}
                    <LinkButton href={`/engagement/surveys/${s.id}`} variant="secondary" size="sm">
                      Mở
                    </LinkButton>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
