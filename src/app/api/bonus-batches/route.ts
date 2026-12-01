import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createBonusBatch, listBonusBatches } from '@/services/bonus.service';
import { bonusBatchSchema } from '@/validations/payroll';

export const GET = withAuth(
  async ({ req }) => ok(await listBonusBatches(Number(req.nextUrl.searchParams.get('year')) || undefined)),
  { module: 'payroll', action: 'manage' },
);

/** POST /api/bonus-batches -> tao dot thuong (thang 13 / KPI tu dong tinh danh sach) */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, bonusBatchSchema);
    const result = await createBonusBatch(input, user);
    await writeAudit({ user, action: 'create', entity: 'bonus_batch', entityId: result.id, changes: input, req });
    return created(result, result.generated ? `Đã tạo đợt thưởng với ${result.generated} nhân viên` : 'Đã tạo đợt thưởng');
  },
  { module: 'payroll', action: 'manage' },
);
