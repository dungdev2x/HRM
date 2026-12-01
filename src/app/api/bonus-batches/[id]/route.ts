import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteBonusBatch, getBonusBatch, listBonusItems, updateBonusBatch } from '@/services/bonus.service';
import { bonusBatchUpdateSchema } from '@/validations/payroll';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params }) => {
    const id = parseId(params.id);
    return ok({ batch: await getBonusBatch(id), items: await listBonusItems(id) });
  },
  { module: 'payroll', action: 'manage' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, bonusBatchUpdateSchema);
    await updateBonusBatch(id, input);
    await writeAudit({ user, action: 'update', entity: 'bonus_batch', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'payroll', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteBonusBatch(id);
    await writeAudit({ user, action: 'delete', entity: 'bonus_batch', entityId: id, req });
    return ok(null, 'Đã xóa đợt thưởng');
  },
  { module: 'payroll', action: 'manage' },
);
