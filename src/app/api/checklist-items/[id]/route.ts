import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { updateChecklistItem } from '@/services/onboarding.service';
import { updateChecklistItemSchema } from '@/validations/onboarding';

/** PUT /api/checklist-items/:id { status, note } - nguoi phu trach hoac HR */
export const PUT = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const input = await parseBody(req, updateChecklistItemSchema);
    const result = await updateChecklistItem(parseId(params.id), input, user);
    return ok(result, result.completed ? 'Đã cập nhật. Danh sách công việc đã hoàn thành' : 'Đã cập nhật công việc');
  },
  { module: 'onboarding' },
);
