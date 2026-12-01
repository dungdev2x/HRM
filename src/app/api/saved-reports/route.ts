import { created, ok, parseBody, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createSavedReport, listSavedReports } from '@/services/saved-report.service';
import { savedReportSchema } from '@/validations/report';

export const GET = withAuth(async ({ user }) => ok(await listSavedReports(user)), { module: 'reports' });

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, savedReportSchema);
    const id = await createSavedReport(input, user);
    await writeAudit({ user, action: 'create', entity: 'saved_report', entityId: id, changes: { name: input.name, dataset: input.dataset_key }, req });
    return created({ id }, 'Đã lưu báo cáo');
  },
  { module: 'reports' },
);
