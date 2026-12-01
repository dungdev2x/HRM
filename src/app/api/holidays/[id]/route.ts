import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteHoliday, getHoliday, updateHoliday } from '@/services/holiday.service';
import { holidaySchema } from '@/validations/attendance';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getHoliday(parseId(params.id))), { module: 'holidays' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, holidaySchema);
    await updateHoliday(id, input);
    await writeAudit({ user, action: 'update', entity: 'holiday', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'holidays', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteHoliday(id);
    await writeAudit({ user, action: 'delete', entity: 'holiday', entityId: id, req });
    return ok(null, 'Đã xóa ngày lễ');
  },
  { module: 'holidays', action: 'manage' },
);
