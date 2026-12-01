import { ok, parseBody, withAuth } from '@/lib/api';
import { previewReport } from '@/services/saved-report.service';
import { reportPreviewSchema } from '@/validations/report';

/** POST /api/saved-reports/preview - xem truoc 50 dong dau trong trinh tao bao cao */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, reportPreviewSchema);
    return ok(await previewReport(input, user, 50));
  },
  { module: 'reports' },
);
