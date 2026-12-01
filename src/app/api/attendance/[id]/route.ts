import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { ForbiddenError } from '@/lib/errors';
import { getAccessScope, inScope } from '@/lib/scope';
import { deleteAttendanceRecord, getAttendanceRecord, updateAttendanceRecord } from '@/services/attendance.service';
import { attendanceRecordSchema } from '@/validations/attendance';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const record = await getAttendanceRecord(parseId(params.id));
    const scope = await getAccessScope(user, 'attendance');
    if (!inScope(scope, record.employee_id)) throw new ForbiddenError();
    return ok(record);
  },
  { module: 'attendance' },
);

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, attendanceRecordSchema);
    await updateAttendanceRecord(id, input);
    await writeAudit({ user, action: 'update', entity: 'attendance_record', entityId: id, changes: input, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'attendance', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteAttendanceRecord(id);
    await writeAudit({ user, action: 'delete', entity: 'attendance_record', entityId: id, req });
    return ok(null, 'Đã xóa bản ghi chấm công');
  },
  { module: 'attendance', action: 'manage' },
);
