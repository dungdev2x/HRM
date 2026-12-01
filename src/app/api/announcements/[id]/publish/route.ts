import { z } from 'zod';
import { ok, parseBody, parseId, withAuth } from '@/lib/api';
import { writeAudit } from '@/lib/audit';
import { togglePublish } from '@/services/announcement.service';

const publishSchema = z.object({ publish: z.boolean().default(true) });

/** POST /api/announcements/:id/publish { publish: true|false } */
export const POST = withAuth<{ id: string }>(
  async ({ req, params, user }) => {
    const id = parseId(params.id);
    const { publish } = await parseBody(req, publishSchema);
    await togglePublish(id, publish);
    await writeAudit({ user, action: publish ? 'publish' : 'unpublish', entity: 'announcement', entityId: id, req });
    return ok({ id }, publish ? 'Đã đăng thông báo' : 'Đã gỡ thông báo');
  },
  { module: 'announcements', action: 'manage' },
);
