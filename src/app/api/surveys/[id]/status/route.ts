import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { setSurveyStatus } from '@/services/survey.service';
import { SURVEY_STATUS_LABELS } from '@/types/engagement';
import { surveyStatusSchema } from '@/validations/engagement';

/** POST /api/surveys/:id/status { status: 'open' | 'closed' | 'draft' } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const { status } = await parseBody(req, surveyStatusSchema);
    await setSurveyStatus(id, status, user);
    await writeAudit({ user, action: `survey_${status}`, entity: 'survey', entityId: id, req });
    return ok({ id, status }, `Khảo sát chuyển sang: ${SURVEY_STATUS_LABELS[status]}`);
  },
  { module: 'engagement', action: 'manage' },
);
