import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteBonusItem, updateBonusItem } from '@/services/bonus.service';
import { bonusItemSchema } from '@/validations/payroll';

type Params = { id: string };

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, bonusItemSchema);
    await updateBonusItem(id, input);
    await writeAudit({ user, action: 'update', entity: 'bonus_item', entityId: id, changes: input, req });
    return ok({ id }, 'Đã cập nhật');
  },
  { module: 'payroll', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteBonusItem(id);
    await writeAudit({ user, action: 'delete', entity: 'bonus_item', entityId: id, req });
    return ok(null, 'Đã xóa khoản thưởng');
  },
  { module: 'payroll', action: 'manage' },
);
