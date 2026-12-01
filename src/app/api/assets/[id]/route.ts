import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { ForbiddenError } from '@/lib/errors';
import { can } from '@/lib/permissions';
import { deleteAsset, getAsset, updateAsset } from '@/services/asset.service';
import { assetSchema } from '@/validations/asset';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const asset = await getAsset(parseId(params.id));
    if (!can(user.role, 'assets', 'manage') && asset.current_holder_id !== user.employee_id) throw new ForbiddenError();
    return ok(asset);
  },
  { module: 'assets' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, assetSchema);
    await updateAsset(id, input);
    await writeAudit({ user, action: 'update', entity: 'asset', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'assets', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteAsset(id);
    await writeAudit({ user, action: 'delete', entity: 'asset', entityId: id, req });
    return ok(null, 'Đã xóa tài sản');
  },
  { module: 'assets', action: 'manage' },
);
