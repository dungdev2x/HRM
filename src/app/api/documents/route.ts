import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createDocument, listDocuments } from '@/services/document.service';
import { createDocumentSchema } from '@/validations/document';

/** GET /api/documents?search=&status=&employee_id=&contract_id= (nhan vien chi thay van ban cua minh) */
export const GET = withAuth(async ({ req, user }) => {
  const q = parseListQuery(req);
  const sp = req.nextUrl.searchParams;
  return ok(
    await listDocuments(
      {
        search: q.search,
        status: sp.get('status') ?? undefined,
        employee_id: Number(sp.get('employee_id')) || undefined,
        contract_id: Number(sp.get('contract_id')) || undefined,
      },
      user,
      q.page,
      q.pageSize,
    ),
  );
});

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, createDocumentSchema);
    const id = await createDocument(input, user);
    await writeAudit({ user, action: 'create', entity: 'generated_document', entityId: id, changes: input, req });
    return created({ id }, 'Đã tạo văn bản');
  },
  { module: 'contracts', action: 'manage' },
);
