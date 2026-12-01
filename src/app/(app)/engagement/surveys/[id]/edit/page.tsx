import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { findOr404, type PageParams } from '@/lib/page';
import { departmentOptions } from '@/services/lookup.service';
import { getSurvey } from '@/services/survey.service';
import { SurveyBuilder } from '../../SurveyBuilder';

export const metadata = { title: 'Sửa khảo sát' };

export default async function EditSurveyPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('engagement', 'manage');
  const { id } = await params;
  const survey = await findOr404(getSurvey(Number(id), user));
  // Da co nguoi tra loi thi khong cho sua cau hoi (tranh lech ket qua)
  if (survey.response_count > 0) redirect(`/engagement/surveys/${survey.id}`);
  const departments = await departmentOptions();
  return (
    <>
      <PageHeader
        title={`Sửa khảo sát: ${survey.title}`}
        breadcrumbs={[{ label: 'Khảo sát', href: '/engagement/surveys' }, { label: survey.title, href: `/engagement/surveys/${survey.id}` }, { label: 'Sửa' }]}
      />
      <SurveyBuilder
        surveyId={survey.id}
        departments={departments}
        initial={{
          title: survey.title,
          description: survey.description ?? '',
          survey_type: survey.survey_type,
          is_anonymous: survey.is_anonymous,
          start_date: survey.start_date ?? '',
          end_date: survey.end_date ?? '',
          target_department_id: survey.target_department_id ? String(survey.target_department_id) : '',
          questions: survey.questions.map((q) => ({ question_type: q.question_type, text: q.text, options: q.options ?? [], required: q.required })),
        }}
      />
    </>
  );
}
