import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, todayString } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { canManageSurveys, getSurvey } from '@/services/survey.service';
import { QUESTION_TYPE_LABELS, SURVEY_STATUS_LABELS } from '@/types/engagement';
import { SurveyAnswerForm } from './SurveyAnswerForm';

export const metadata = { title: 'Khảo sát' };

export default async function SurveyDetailPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('engagement');
  const { id } = await params;
  const survey = await findOr404(getSurvey(Number(id), user));
  const manage = canManageSurveys(user);
  const today = todayString();
  const withinDates = (!survey.start_date || today >= survey.start_date) && (!survey.end_date || today <= survey.end_date);
  const canAnswer = survey.status === 'open' && withinDates && !survey.answered;

  return (
    <>
      <PageHeader
        title={survey.title}
        description={`${survey.question_count} câu hỏi · ${survey.target_department_name ?? 'Toàn công ty'}${survey.end_date ? ` · hạn ${formatDate(survey.end_date)}` : ''}`}
        breadcrumbs={[{ label: 'Khảo sát', href: '/engagement/surveys' }, { label: survey.title }]}
        actions={
          <>
            <StatusBadge value={survey.status} labels={SURVEY_STATUS_LABELS} tones={{ open: 'green', draft: 'gray', closed: 'blue' }} />
            {survey.is_anonymous && <Badge tone="purple">Ẩn danh</Badge>}
            {manage && (
              <>
                {survey.status !== 'open' && (
                  <ActionButton
                    endpoint={`/api/surveys/${survey.id}/status`}
                    body={{ status: 'open' }}
                    variant="success"
                    size="md"
                    confirmTitle={survey.status === 'closed' ? 'Mở lại khảo sát' : 'Mở khảo sát'}
                    confirmMessage="Khảo sát sẽ được mở để nhân viên trả lời và hệ thống sẽ gửi thông báo mời tham gia tới người nhận."
                    confirmLabel={survey.status === 'closed' ? 'Mở lại' : 'Mở khảo sát'}
                  >
                    {survey.status === 'closed' ? 'Mở lại' : 'Mở khảo sát'}
                  </ActionButton>
                )}
                {survey.status === 'open' && (
                  <ActionButton
                    endpoint={`/api/surveys/${survey.id}/status`}
                    body={{ status: 'closed' }}
                    size="md"
                    tone="warning"
                    confirmTitle="Đóng khảo sát"
                    confirmMessage={`Khảo sát “${survey.title}” sẽ ngừng nhận câu trả lời mới. Bạn có thể mở lại khi cần.`}
                    confirmLabel="Đóng khảo sát"
                  >
                    Đóng khảo sát
                  </ActionButton>
                )}
                {survey.response_count > 0 ? (
                  <LinkButton href={`/engagement/surveys/${survey.id}/results`}>Xem kết quả ({survey.response_count})</LinkButton>
                ) : (
                  <ActionMenu
                    variant="button"
                    label="Thao tác"
                    items={[
                      { kind: 'link', label: 'Chỉnh sửa', icon: 'edit', href: `/engagement/surveys/${survey.id}/edit` },
                      { kind: 'separator' },
                      {
                        kind: 'delete',
                        endpoint: `/api/surveys/${survey.id}`,
                        redirectTo: '/engagement/surveys',
                        confirmTitle: 'Xóa khảo sát',
                        confirmMessage: `Khảo sát “${survey.title}” cùng toàn bộ câu hỏi sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                      },
                    ]}
                  />
                )}
              </>
            )}
          </>
        }
      />
      <div className="mx-auto max-w-3xl space-y-6">
        {survey.description && <Card><p className="text-sm whitespace-pre-line text-slate-700">{survey.description}</p></Card>}
        {survey.answered ? (
          <Card>
            <p className="text-center text-sm text-emerald-700">✓ Bạn đã trả lời khảo sát này. Cảm ơn bạn đã đóng góp ý kiến!</p>
          </Card>
        ) : canAnswer ? (
          <>
            {survey.is_anonymous && (
              <p className="rounded-md border border-violet-200 bg-violet-50 px-4 py-2 text-sm text-violet-800">
                🔒 Khảo sát ẩn danh: hệ thống chỉ ghi nhận bạn <strong>đã tham gia</strong>, câu trả lời được lưu tách riêng và không gắn với tên bạn.
              </p>
            )}
            <SurveyAnswerForm surveyId={survey.id} questions={survey.questions} />
          </>
        ) : (
          <Card title="Nội dung câu hỏi">
            <p className="mb-4 text-sm text-slate-500">
              {survey.status === 'draft'
                ? 'Khảo sát đang ở trạng thái nháp, nhân viên chưa thấy được.'
                : survey.status === 'closed'
                  ? 'Khảo sát đã đóng.'
                  : 'Khảo sát chưa đến hoặc đã quá thời gian trả lời.'}
            </p>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
              {survey.questions.map((q) => (
                <li key={q.id}>
                  {q.text} <span className="text-xs text-slate-400">({QUESTION_TYPE_LABELS[q.question_type]}{q.required ? ', bắt buộc' : ''})</span>
                  {q.options && <span className="block text-xs text-slate-500">{q.options.join(' · ')}</span>}
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    </>
  );
}
