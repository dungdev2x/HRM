import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { can } from '@/lib/permissions';
import { createAsset, listAssets } from '@/services/asset.service';
import { assetSchema } from '@/validations/asset';

/** GET /api/assets?search=&status=&category_id=&department_id=&page=  (nhan vien chi thay tai san minh dang giu) */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    const selfOnly = !can(user.role, 'assets', 'manage') || sp.get('mine') === '1';
    return ok(
      await listAssets(
        {
          search: q.search,
          status: sp.get('status') ?? undefined,
          category_id: sp.get('category_id') ?? undefined,
          department_id: sp.get('department_id') ?? undefined,
          holder_id: selfOnly ? (user.employee_id ?? -1) : undefined,
        },
        q.page,
        q.pageSize,
      ),
    );
  },
  { module: 'assets' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, assetSchema);
    const id = await createAsset(input);
    await writeAudit({ user, action: 'create', entity: 'asset', entityId: id, changes: input, req });
    return created({ id });
  },
  { module: 'assets', action: 'manage' },
);
