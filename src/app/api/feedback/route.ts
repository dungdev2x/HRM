import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { listFeedback, submitFeedback } from '@/services/feedback.service';
import { feedbackSchema } from '@/validations/engagement';

/** GET /api/feedback (nguoi phu trach) */
export const GET = withAuth(
  async ({ req }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listFeedback({ status: sp.get('status') ?? undefined, category: sp.get('category') ?? undefined, search: q.search }, q.page, q.pageSize),
    );
  },
  { module: 'engagement', action: 'manage' },
);

/**
 * POST /api/feedback - gui gop y AN DANH.
 * Can dang nhap de chong spam, nhung KHONG luu bat ky thong tin nao ve nguoi gui va KHONG ghi audit log.
 */
export const POST = withAuth(
  async ({ req }) => {
    const code = await submitFeedback(await parseBody(req, feedbackSchema));
    return created({ tracking_code: code }, 'Đã gửi góp ý ẩn danh');
  },
  { module: 'engagement' },
);
