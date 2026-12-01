import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import {
  deleteAnnouncement,
  getAnnouncementForUser,
  updateAnnouncement,
} from '@/services/announcement.service';
import { announcementSchema } from '@/validations/announcement';

type Params = { id: string };

export const GET = withAuth<Params>(async ({ params, user }) => ok(await getAnnouncementForUser(parseId(params.id), user)), {
  module: 'announcements',
});

export const PUT = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const input = await parseBody(req, announcementSchema);
    await updateAnnouncement(id, input);
    await writeAudit({ user, action: 'update', entity: 'announcement', entityId: id, changes: { title: input.title }, req });
    return ok({ id }, 'Cập nhật thành công');
  },
  { module: 'announcements', action: 'manage' },
);

export const DELETE = withAuth<Params>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    await deleteAnnouncement(id);
    await writeAudit({ user, action: 'delete', entity: 'announcement', entityId: id, req });
    return ok(null, 'Đã xóa thông báo');
  },
  { module: 'announcements', action: 'manage' },
);
