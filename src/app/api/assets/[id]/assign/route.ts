import { created, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { assignAsset } from '@/services/asset.service';
import { assetAssignSchema } from '@/validations/asset';

type Params = { id: string };

/** POST /api/assets/:id/assign { employee_id, assigned_date, expected_return_date?, condition_on_assign, note? } */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, assetAssignSchema);
    const assignmentId = await assignAsset(id, input, user);
    await writeAudit({ user, action: 'assign', entity: 'asset', entityId: id, changes: input, req });
    return created({ id: assignmentId }, 'Đã cấp phát tài sản');
  },
  { module: 'assets', action: 'manage' },
);
