import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { cancelEmployeeChange } from '@/services/employee-change.service';
import { cancelEmployeeChangeSchema } from '@/validations/employee-change';

type Params = { id: string; changeId: string };

/** Huy quyet dinh dang cho hieu luc */
export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const changeId = parseId(params.changeId);
    const input = await parseBody(req, cancelEmployeeChangeSchema);
    await cancelEmployeeChange(parseId(params.id), changeId, input.cancel_reason, user, req);
    return ok({ id: changeId }, 'Đã hủy quyết định');
  },
  { module: 'employees', action: 'manage' },
);
