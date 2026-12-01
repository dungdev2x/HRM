import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteSurvey, getSurvey, updateSurvey } from '@/services/survey.service';
import { surveySchema } from '@/validations/engagement';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getSurvey(parseId(params.id), user)), { module: 'engagement' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await updateSurvey(id, await parseBody(req, surveySchema), user);
    await writeAudit({ user, action: 'update', entity: 'survey', entityId: id, req });
    return ok({ id }, 'Đã cập nhật khảo sát');
  },
  { module: 'engagement', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteSurvey(id, user);
    await writeAudit({ user, action: 'delete', entity: 'survey', entityId: id, req });
    return ok(null, 'Đã xóa khảo sát');
  },
  { module: 'engagement', action: 'manage' },
);
