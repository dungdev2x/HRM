import { created, ok, parseBody, parseListQuery, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { createAnnouncement, listAnnouncements } from '@/services/announcement.service';
import { announcementSchema } from '@/validations/announcement';

/** GET /api/announcements?search=&category=&state=&page= */
export const GET = withAuth(
  async ({ req, user }) => {
    const q = parseListQuery(req);
    const sp = req.nextUrl.searchParams;
    return ok(
      await listAnnouncements(user, {
        search: q.search,
        category: sp.get('category') ?? undefined,
        state: sp.get('state') ?? undefined,
        page: q.page,
        pageSize: q.pageSize,
      }),
    );
  },
  { module: 'announcements' },
);

export const POST = withAuth(
  async ({ req, user }) => {
    const input = await parseBody(req, announcementSchema);
    const id = await createAnnouncement(input, user);
    await writeAudit({ user, action: 'create', entity: 'announcement', entityId: id, changes: { title: input.title }, req });
    return created({ id });
  },
  { module: 'announcements', action: 'manage' },
);
