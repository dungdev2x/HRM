import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { returnAsset } from '@/services/asset.service';
import { assetReturnSchema } from '@/validations/asset';

type Params = { id: string };

/** POST /api/assets/:id/return { returned_date, condition_on_return, note? } */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, assetReturnSchema);
    await returnAsset(id, input);
    await writeAudit({ user, action: 'return', entity: 'asset', entityId: id, changes: input, req });
    return ok({ id }, 'Đã thu hồi tài sản');
  },
  { module: 'assets', action: 'manage' },
);
