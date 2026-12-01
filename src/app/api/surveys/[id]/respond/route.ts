import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { submitSurveyResponse } from '@/services/survey.service';
import { surveyResponseSchema } from '@/validations/engagement';

/**
 * POST /api/surveys/:id/respond
 * Khong ghi audit log (audit log luu user_id + thoi diem, co the doi chieu voi cau tra loi an danh).
 */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    await submitSurveyResponse(parseId(params.id), user, await parseBody(req, surveyResponseSchema));
    return ok(null, 'Cảm ơn bạn đã tham gia khảo sát!');
  },
  { module: 'engagement' },
);
