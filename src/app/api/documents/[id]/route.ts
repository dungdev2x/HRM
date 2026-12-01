import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { ForbiddenError } from '@/lib/errors';
import { canManageDocuments, deleteDocument, getDocument, updateDocument } from '@/services/document.service';
import { updateDocumentSchema } from '@/validations/document';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => {
  const doc = await getDocument(parseId(params.id), user);
  // Khong tra anh chu ky qua API danh sach/chi tiet cho nguoi khong quan ly (giam du lieu nhay cam)
  return ok(canManageDocuments(user) || doc.employee_id === user.employee_id ? doc : { ...doc, signature_image: null });
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, updateDocumentSchema);
    await updateDocument(id, input);
    await writeAudit({ user, action: 'update', entity: 'generated_document', entityId: id, changes: { title: input.title }, req });
    return ok({ id }, 'Đã lưu văn bản');
  },
  { module: 'contracts', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    if (!canManageDocuments(user)) throw new ForbiddenError();
    const id = parseId(params.id);
    await deleteDocument(id);
    await writeAudit({ user, action: 'delete', entity: 'generated_document', entityId: id, req });
    return ok(null, 'Đã xóa văn bản');
  },
  { module: 'contracts', action: 'manage' },
);
