import { created, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createDocument, listDocuments } from '@/services/employee-profile.service';
import { getEmployeeForUser } from '@/services/employee.service';
import { documentSchema } from '@/validations/employee';

type Params = { id: string };

export const GET = withAuth<Params>(
  async ({ params, user }) => {
    const id = parseId(params.id);
    await getEmployeeForUser(id, user);
    return ok(await listDocuments(id));
  },
  { module: 'employees' },
);

export const POST = withAuth<Params>(
  async ({ req, params, user }) => {
    const employeeId = parseId(params.id);
    const input = await parseBody(req, documentSchema);
    const id = await createDocument(employeeId, input, user);
    await writeAudit({ user, action: 'create', entity: 'employee_document', entityId: id, changes: { employee_id: employeeId, ...input }, req });
    return created({ id }, 'Đã thêm tài liệu');
  },
  { module: 'employees', action: 'manage' },
);
