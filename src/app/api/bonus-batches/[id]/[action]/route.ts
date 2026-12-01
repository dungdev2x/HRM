import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { AppError } from '@/lib/errors';
import { approveBonusBatch, regenerateBonusItems, unapproveBonusBatch } from '@/services/bonus.service';

type Params = { id: string; action: string };

/** POST /api/bonus-batches/:id/(approve|unapprove|regenerate) */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    switch (params.action) {
      case 'approve':
        await approveBonusBatch(id, user);
        await writeAudit({ user, action: 'approve', entity: 'bonus_batch', entityId: id, req });
        return ok({ id }, 'Đã duyệt đợt thưởng');
      case 'unapprove':
        await unapproveBonusBatch(id);
        await writeAudit({ user, action: 'unapprove', entity: 'bonus_batch', entityId: id, req });
        return ok({ id }, 'Đã hủy duyệt, đợt thưởng trở về nháp');
      case 'regenerate': {
        const count = await regenerateBonusItems(id);
        await writeAudit({ user, action: 'regenerate', entity: 'bonus_batch', entityId: id, changes: { count }, req });
        return ok({ id, count }, `Đã tính lại cho ${count} nhân viên`);
      }
      default:
        throw new AppError('Hành động không hợp lệ', 404);
    }
  },
  { module: 'payroll', action: 'manage' },
);
