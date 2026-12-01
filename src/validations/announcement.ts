import { z } from 'zod';
import { bool, optionalDateTime, optionalId, requiredString } from '@/lib/validation';
import { ANNOUNCEMENT_CATEGORIES, PRIORITIES } from '@/types';

export const announcementSchema = z
  .object({
    title: requiredString('Tiêu đề', 255),
    content: requiredString('Nội dung', 50000),
    category: z.enum(ANNOUNCEMENT_CATEGORIES, { error: 'Danh mục không hợp lệ' }).default('general'),
    priority: z.enum(PRIORITIES, { error: 'Mức độ không hợp lệ' }).default('normal'),
    department_id: optionalId(),
    is_pinned: bool(),
    published_at: optionalDateTime(),
    expires_at: optionalDateTime(),
  })
  .refine((d) => !d.published_at || !d.expires_at || d.published_at < d.expires_at, {
    message: 'Ngày hết hạn phải sau ngày đăng',
    path: ['expires_at'],
  });
export type AnnouncementInput = z.infer<typeof announcementSchema>;
