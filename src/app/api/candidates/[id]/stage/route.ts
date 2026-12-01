import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { changeCandidateStage } from '@/services/recruitment.service';
import { candidateStageSchema } from '@/validations/recruitment';

/** POST /api/candidates/:id/stage { stage } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const { stage } = await parseBody(req, candidateStageSchema);
    await changeCandidateStage(id, stage);
    await writeAudit({ user, action: 'change_stage', entity: 'candidate', entityId: id, changes: { stage }, req });
    return ok({ id }, 'Đã cập nhật giai đoạn');
  },
  { module: 'recruitment', action: 'manage' },
);
