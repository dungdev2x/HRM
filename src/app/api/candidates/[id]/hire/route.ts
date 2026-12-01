import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { hireCandidate } from '@/services/recruitment.service';
import { hireCandidateSchema } from '@/validations/recruitment';

/** POST /api/candidates/:id/hire -> tao ho so nhan vien, tra ve { id: employeeId } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, hireCandidateSchema);
    const employeeId = await hireCandidate(id, input, user);
    await writeAudit({
      user,
      action: 'hire',
      entity: 'candidate',
      entityId: id,
      description: `Tuyển ứng viên thành nhân viên #${employeeId}`,
      changes: input,
      req,
    });
    return ok({ id: employeeId }, 'Đã tạo hồ sơ nhân viên từ ứng viên');
  },
  { module: 'recruitment', action: 'manage' },
);
