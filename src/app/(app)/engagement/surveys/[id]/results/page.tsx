import { ColumnChart } from '@/components/charts/ColumnChart';
import { DonutChart } from '@/components/charts/DonutChart';
import { HBarChart } from '@/components/charts/HBarChart';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatNumber } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { getSurveyResults } from '@/services/survey.service';
import { QUESTION_TYPE_LABELS } from '@/types/engagement';

export const metadata = { title: 'Kết quả khảo sát' };

function enpsTone(score: number): string {
  if (score >= 30) return 'text-emerald-700';
  if (score >= 0) return 'text-amber-700';
  return 'text-red-700';
}

export default async function SurveyResultsPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('engagement', 'manage');
  const { id } = await params;
  const r = await findOr404(getSurveyResults(Number(id), user));
  const s = r.survey;
  const rate = s.target_count ? Math.round((r.response_count / s.target_count) * 100) : 0;
  const tooFew = r.response_count < r.anonymity_threshold;

  return (
    <>
      <PageHeader
        title={`Kết quả: ${s.title}`}
        description={`${r.response_count}/${s.target_count} người tham gia (${rate}%)${s.is_anonymous ? ' · khảo sát ẩn danh' : ''}`}
        breadcrumbs={[{ label: 'Khảo sát', href: '/engagement/surveys' }, { label: s.title, href: `/engagement/surveys/${s.id}` }, { label: 'Kết quả' }]}
      />
      {tooFew && s.is_anonymous && (
        <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Mới có {r.response_count} phản hồi (dưới {r.anonymity_threshold}). Các câu trả lời tự do và phân tích theo phòng ban được ẩn để bảo vệ tính ẩn danh.
        </p>
      )}
      <div className="space-y-6" data-tour="survey-results">
        {r.questions.map((qr, i) => (
          <Card
            key={qr.question.id}
            title={
              <span>
                {i + 1}. {qr.question.text}
                <span className="ml-2 text-xs font-normal text-slate-400">
                  {QUESTION_TYPE_LABELS[qr.question.question_type]} · {qr.answer_count} trả lời
                </span>
              </span>
            }
          >
            {qr.question.question_type === 'enps' && qr.enps && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="flex flex-col items-center justify-center rounded-lg bg-slate-50 p-6 text-center">
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Điểm eNPS</p>
                  <p className={`text-5xl font-bold tabular-nums ${enpsTone(qr.enps.score)}`}>{qr.enps.score > 0 ? `+${qr.enps.score}` : qr.enps.score}</p>
                  <p className="mt-1 text-xs text-slate-500">thang −100 → +100 · trung bình {formatNumber(qr.average)} điểm</p>
                </div>
                <DonutChart
                  data={[
                    { label: 'Ủng hộ (9–10)', value: qr.enps.promoters },
                    { label: 'Trung lập (7–8)', value: qr.enps.passives },
                    { label: 'Không ủng hộ (0–6)', value: qr.enps.detractors },
                  ]}
                  centerLabel="phản hồi"
                  size={150}
                />
                <ColumnChart categories={qr.distribution.map((d) => d.label)} series={[{ name: 'Số người', values: qr.distribution.map((d) => d.value) }]} height={180} />
              </div>
            )}
            {qr.question.question_type === 'rating_5' && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="flex flex-col items-center justify-center rounded-lg bg-slate-50 p-6 text-center">
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Điểm trung bình</p>
                  <p className="text-4xl font-bold text-slate-900 tabular-nums">{formatNumber(qr.average)}<span className="text-lg text-slate-400">/5</span></p>
                  <p className="text-xl text-amber-400" aria-hidden="true">
                    {'★'.repeat(Math.round(qr.average ?? 0))}
                    <span className="text-slate-200">{'★'.repeat(5 - Math.round(qr.average ?? 0))}</span>
                  </p>
                </div>
                <div className="lg:col-span-2">
                  <ColumnChart categories={qr.distribution.map((d) => d.label)} series={[{ name: 'Số người', values: qr.distribution.map((d) => d.value) }]} height={180} />
                </div>
              </div>
            )}
            {(qr.question.question_type === 'single_choice' || qr.question.question_type === 'multi_choice') && (
              <HBarChart data={qr.distribution} valueLabel="Số người chọn" maxRows={20} />
            )}
            {qr.question.question_type === 'text' &&
              (tooFew && s.is_anonymous ? (
                <p className="text-sm text-slate-400">Ẩn cho đến khi đủ {r.anonymity_threshold} phản hồi.</p>
              ) : qr.texts.length === 0 ? (
                <p className="text-sm text-slate-400">Chưa có câu trả lời</p>
              ) : (
                <ul className="max-h-96 space-y-2 overflow-y-auto">
                  {qr.texts.map((t, ti) => (
                    <li key={ti} className="rounded-md bg-slate-50 px-3 py-2 text-sm whitespace-pre-line text-slate-700">
                      {t}
                    </li>
                  ))}
                </ul>
              ))}
          </Card>
        ))}
        {r.questions.some((q) => q.question.question_type === 'enps') && (
          <Card title="eNPS theo phòng ban">
            {r.enps_by_department.length === 0 ? (
              <p className="text-sm text-slate-400">Chưa có phòng ban nào đủ {r.anonymity_threshold} phản hồi để hiển thị riêng.</p>
            ) : (
              <HBarChart
                data={r.enps_by_department.map((d) => ({ label: `${d.department_name} (${d.responses})`, value: d.score }))}
                valueLabel="eNPS"
              />
            )}
            <p className="mt-2 text-xs text-slate-500">Chỉ hiển thị phòng ban có từ {r.anonymity_threshold} phản hồi trở lên.</p>
          </Card>
        )}
      </div>
    </>
  );
}
