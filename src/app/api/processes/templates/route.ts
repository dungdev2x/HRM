import { ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createProcessTemplate, listProcessTemplates } from '@/services/process.service';
import { processTemplateSchema } from '@/validations/process';

/** GET /api/processes/templates?active=1 */
export const GET = withAuth(
  async ({ req }) => ok(await listProcessTemplates({ activeOnly: req.nextUrl.searchParams.get('active') === '1', search: req.nextUrl.searchParams.get('search') ?? undefined })),
  { module: 'processes' },
);

/** POST /api/processes/templates -> tao mau quy trinh kem cac buoc */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, processTemplateSchema);
    const id = await createProcessTemplate(user, input);
    await writeAudit({ user, action: 'create', entity: 'process_template', entityId: id, description: input.name, req });
    return ok({ id }, 'Đã tạo mẫu quy trình');
  },
  { module: 'processes', action: 'manage' },
);
