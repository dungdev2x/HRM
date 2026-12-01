import { z } from 'zod';
import { ok, parseBody, withAuth } from '@/lib/api';
import { generateCelebrationPosts } from '@/services/social.service';

const schema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });

/** POST { date? } - HR tao bai chuc mung sinh nhat / ky niem cho 1 ngay (mac dinh hom nay) */
export const POST = withAuth(
  async ({ req }) => {
    const input = await parseBody(req, schema);
    const count = await generateCelebrationPosts(input.date);
    return ok({ count }, count ? `Đã tạo ${count} bài chúc mừng` : 'Không có bài chúc mừng mới');
  },
  { module: 'social', action: 'manage' },
);
