import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createAssetCategory, listAssetCategories } from '@/services/asset.service';
import { assetCategorySchema } from '@/validations/asset';

export const GET = withAuth(async ({ req }) => ok(await listAssetCategories(req.nextUrl.searchParams.get('search') ?? undefined)), {
  module: 'assets',
});

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, assetCategorySchema);
    const id = await createAssetCategory(input);
    await writeAudit({ user, action: 'create', entity: 'asset_category', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'assets', action: 'manage' },
);
