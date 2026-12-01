import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteSalaryAdvance, getSalaryAdvance } from '@/services/salary-advance.service';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getSalaryAdvance(parseId(params.id), user)), {
  module: 'finance',
});

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteSalaryAdvance(id, user);
    await writeAudit({ user, action: 'delete', entity: 'salary_advance', entityId: id, req });
    return ok(null, 'Đã xóa đề nghị tạm ứng');
  },
  { module: 'finance' },
);
