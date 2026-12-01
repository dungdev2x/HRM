import { getClientIp, ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { signDocument } from '@/services/document.service';
import { signDocumentSchema } from '@/validations/document';

/** POST /api/documents/:id/sign -> nhan vien ky dien tu noi bo */
export const POST = withAuth<{ id: string }>(async ({ req, params, user }) => {
  const id = parseId(params.id);
  const input = await parseBody(req, signDocumentSchema);
  await signDocument(id, input, user, getClientIp(req));
  await writeAudit({ user, action: 'sign', entity: 'generated_document', entityId: id, req });
  return ok({ id }, 'Đã ký văn bản');
});
