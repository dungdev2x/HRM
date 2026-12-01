import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ');

export const scheduleCellRefSchema = z.object({
  employee_id: z.coerce.number().int().positive(),
  date: isoDate,
});

/** PUT: gan / xoa ca 1 o (shift_id null = xoa ca dieu chinh) */
export const scheduleSetSchema = scheduleCellRefSchema.extend({
  shift_id: z.coerce.number().int().positive().nullable(),
});
export type ScheduleSetInput = z.infer<typeof scheduleSetSchema>;

/** POST: thao tac hang loat */
export const scheduleActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('bulk'),
    cells: z.array(scheduleCellRefSchema).min(1, 'Chưa chọn ô lịch nào').max(500),
    shift_id: z.coerce.number().int().positive().nullable(),
  }),
  z.object({
    action: z.literal('off'),
    cells: z.array(scheduleCellRefSchema).min(1, 'Chưa chọn ô lịch nào').max(500),
  }),
  z.object({
    action: z.literal('move'),
    from: scheduleCellRefSchema,
    to: scheduleCellRefSchema,
    shift_id: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal('copy_week'),
    week: isoDate,
    employee_ids: z.array(z.coerce.number().int().positive()).max(500),
  }),
]);
export type ScheduleActionInput = z.infer<typeof scheduleActionSchema>;
