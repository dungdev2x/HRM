import { z } from 'zod';
import { optionalDate, optionalId, optionalString, requiredString } from '@/lib/validation';
import { TASK_PRIORITIES, TASK_STATUSES } from '@/types/task';

/** Tao / sua cong viec */
export const taskSchema = z
  .object({
    title: requiredString('Tên công việc', 200),
    description: optionalString(10000),
    priority: z.enum(TASK_PRIORITIES, { error: 'Độ ưu tiên không hợp lệ' }).default('medium'),
    assignee_id: optionalId(),
    start_date: optionalDate(),
    due_date: optionalDate(),
    progress: z
      .preprocess((v) => (v === '' || v === undefined || v === null ? 0 : Number(v)), z.number().int().min(0, 'Tiến độ từ 0 đến 100').max(100, 'Tiến độ từ 0 đến 100'))
      .optional()
      .transform((v) => v ?? 0),
  })
  .refine((d) => !d.start_date || !d.due_date || d.due_date >= d.start_date, {
    message: 'Hạn hoàn thành phải sau hoặc bằng ngày bắt đầu',
    path: ['due_date'],
  });
export type TaskInput = z.infer<typeof taskSchema>;

/** Keo tha tren kanban: trang thai moi + thu tu id trong cot dich (sau khi tha) */
export const taskMoveSchema = z.object({
  status: z.enum(TASK_STATUSES, { error: 'Trạng thái không hợp lệ' }),
  order: z.array(z.coerce.number().int().positive()).max(1000).optional(),
});
export type TaskMoveInput = z.infer<typeof taskMoveSchema>;

export const taskCommentSchema = z.object({
  content: requiredString('Nội dung', 5000),
});

export const checklistCreateSchema = z.object({
  content: requiredString('Nội dung', 255),
});

export const checklistUpdateSchema = z.object({
  content: z.string().trim().min(1).max(255).optional(),
  is_done: z.coerce.boolean().optional(),
});
