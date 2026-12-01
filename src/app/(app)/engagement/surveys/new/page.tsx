import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { departmentOptions } from '@/services/lookup.service';
import { SurveyBuilder } from '../SurveyBuilder';

export const metadata = { title: 'Tạo khảo sát' };

export default async function NewSurveyPage() {
  await requirePageAccess('engagement', 'manage');
  const departments = await departmentOptions();
  return (
    <>
      <PageHeader
        title="Tạo khảo sát"
        description="Khảo sát được lưu nháp; mở khảo sát để gửi thông báo mời nhân viên tham gia."
        breadcrumbs={[{ label: 'Khảo sát', href: '/engagement/surveys' }, { label: 'Tạo mới' }]}
      />
      <SurveyBuilder
        departments={departments}
        initial={{
          title: '',
          description: '',
          survey_type: 'custom',
          is_anonymous: true,
          start_date: '',
          end_date: '',
          target_department_id: '',
          questions: [{ question_type: 'rating_5', text: '', options: [], required: true }],
        }}
      />
    </>
  );
}
