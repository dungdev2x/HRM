import { ok, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteDocument } from '@/services/employee-profile.service';

type Params = { id: string; documentId: string };

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.documentId);
    await deleteDocument(parseId(params.id), id);
    await writeAudit({ user, action: 'delete', entity: 'employee_document', entityId: id, req });
    return ok(null, 'Đã xóa tài liệu');
  },
  { module: 'employees', action: 'manage' },
);
