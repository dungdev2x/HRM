import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createTemplate, listTemplates } from '@/services/document.service';
import { documentTemplateSchema } from '@/validations/document';

/** GET /api/document-templates?search=&doc_type=&is_active= */
export const GET = withAuth(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    return ok(
      await listTemplates({
        search: sp.get('search') ?? undefined,
        doc_type: sp.get('doc_type') ?? undefined,
        is_active: sp.get('is_active') ?? undefined,
      }),
    );
  },
  { module: 'contracts', action: 'manage' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, documentTemplateSchema);
    const id = await createTemplate(input);
    await writeAudit({ user, action: 'create', entity: 'document_template', entityId: id, changes: { code: input.code, name: input.name }, req });
    return created({ id });
  },
  { module: 'contracts', action: 'manage' },
);
