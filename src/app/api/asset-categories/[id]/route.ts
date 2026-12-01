import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteAssetCategory, getAssetCategory, updateAssetCategory } from '@/services/asset.service';
import { assetCategorySchema } from '@/validations/asset';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getAssetCategory(parseId(params.id))), { module: 'assets' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, assetCategorySchema);
    await updateAssetCategory(id, input);
    await writeAudit({ user, action: 'update', entity: 'asset_category', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'assets', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteAssetCategory(id);
    await writeAudit({ user, action: 'delete', entity: 'asset_category', entityId: id, req });
    return ok(null, 'Đã xóa loại tài sản');
  },
  { module: 'assets', action: 'manage' },
);
