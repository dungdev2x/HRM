import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteTemplate, getTemplate, updateTemplate } from '@/services/document.service';
import { documentTemplateSchema } from '@/validations/document';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getTemplate(parseId(params.id))), { module: 'contracts', action: 'manage' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, documentTemplateSchema);
    await updateTemplate(id, input);
    await writeAudit({ user, action: 'update', entity: 'document_template', entityId: id, changes: { code: input.code, name: input.name }, req });
    return ok({ id }, 'Đã lưu mẫu văn bản');
  },
  { module: 'contracts', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteTemplate(id);
    await writeAudit({ user, action: 'delete', entity: 'document_template', entityId: id, req });
    return ok(null, 'Đã xóa mẫu văn bản');
  },
  { module: 'contracts', action: 'manage' },
);
