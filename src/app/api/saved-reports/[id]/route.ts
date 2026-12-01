import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { deleteSavedReport, getSavedReport, updateSavedReport } from '@/services/saved-report.service';
import { savedReportSchema } from '@/validations/report';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getSavedReport(parseId(params.id), user)), { module: 'reports' });

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, savedReportSchema);
    await updateSavedReport(id, input, user);
    await writeAudit({ user, action: 'update', entity: 'saved_report', entityId: id, changes: { name: input.name }, req });
    return ok({ id }, 'Đã cập nhật báo cáo');
  },
  { module: 'reports' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteSavedReport(id, user);
    await writeAudit({ user, action: 'delete', entity: 'saved_report', entityId: id, req });
    return ok(null, 'Đã xóa báo cáo');
  },
  { module: 'reports' },
);
