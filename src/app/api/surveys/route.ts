import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createSurvey, listSurveys } from '@/services/survey.service';
import { surveySchema } from '@/validations/engagement';

export const GET = withAuth(async ({ user }) => ok(await listSurveys(user)), { module: 'engagement' });

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, surveySchema);
    const id = await createSurvey(input, user);
    await writeAudit({ user, action: 'create', entity: 'survey', entityId: id, req });
    return created({ id }, 'Đã tạo khảo sát (nháp)');
  },
  { module: 'engagement', action: 'manage' },
);
