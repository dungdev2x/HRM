import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteProcessTemplate, getProcessTemplate, updateProcessTemplate } from '@/services/process.service';
import { processTemplateSchema } from '@/validations/process';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params }) => ok(await getProcessTemplate(parseId(params.id))), { module: 'processes' });

/** PUT /api/processes/templates/:id -> cap nhat mau (thay toan bo danh sach buoc) */
export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, processTemplateSchema);
    await updateProcessTemplate(id, user, input);
    await writeAudit({ user, action: 'update', entity: 'process_template', entityId: id, description: input.name, req });
    return ok({ id }, 'Đã lưu mẫu quy trình');
  },
  { module: 'processes', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const t = await deleteProcessTemplate(id);
    await writeAudit({ user, action: 'delete', entity: 'process_template', entityId: id, description: t.name, req });
    return ok(null, 'Đã xóa mẫu quy trình');
  },
  { module: 'processes', action: 'manage' },
);
