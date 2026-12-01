import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createProfileRequest, listProfileRequests } from '@/services/profile-request.service';
import { profileRequestSchema } from '@/validations/profile-request';

/** GET /api/profile-requests?status=&search= (nhan vien: cua minh; HR: tat ca) */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(await listProfileRequests(user, { status: sp.get('status') ?? undefined, search: q.search }, q.page, q.pageSize));
  },
  { module: 'profile_requests' },
);

/** POST /api/profile-requests - nhan vien gui de nghi cap nhat ho so cua chinh minh */
export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, profileRequestSchema);
    const id = await createProfileRequest(user, input);
    await writeAudit({ user, action: 'create', entity: 'profile_change_request', entityId: id, req });
    return created({ id }, 'Đã gửi đề nghị cập nhật hồ sơ');
  },
  { module: 'profile_requests' },
);
