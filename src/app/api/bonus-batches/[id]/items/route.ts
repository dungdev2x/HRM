import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { listBonusItems, upsertBonusItem } from '@/services/bonus.service';
import { bonusItemSchema } from '@/validations/payroll';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await listBonusItems(parseId(params.id))), {
  module: 'payroll',
  action: 'manage',
});

/** POST /api/bonus-batches/:id/items -> them / cap nhat thuong cua 1 nhan vien */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const batchId = parseId(params.id);
    const input = await parseBody(req, bonusItemSchema);
    const id = await upsertBonusItem(batchId, input);
    await writeAudit({ user, action: 'upsert', entity: 'bonus_item', entityId: id, changes: { ...input, bonus_batch_id: batchId }, req });
    return created({ id }, 'Đã lưu khoản thưởng');
  },
  { module: 'payroll', action: 'manage' },
);
