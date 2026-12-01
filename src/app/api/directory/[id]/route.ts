import { ok, parseId, withAuth } from '@/lib/api';
import { getDirectoryProfile } from '@/services/directory.service';

/** GET /api/directory/:id - thong tin cong viec cong khai cua 1 nhan vien (danh ba) */
export const GET = withAuth<{ id: string }>(async ({ params }) => ok(await getDirectoryProfile(parseId(params.id))), {
  module: 'directory',
});
