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

/* ------------------------------ Xep ca tu dong ------------------------------ */

/**
 * Tuy chon xep ca tu dong. Gioi han theo Bo luat Lao dong 2019 - chi cho phep CHAT hon luat:
 * - gio lam toi da/tuan <= 48 (Dieu 105)
 * - nghi giua 2 ca >= 12 gio (Dieu 109)
 * - toi da 6 ngay lam lien tiep (Dieu 111: moi tuan nghi it nhat 24 gio lien tuc)
 */
export const autoScheduleOptionsSchema = z.object({
  max_weekly_hours: z.coerce.number().min(8, 'Tối thiểu 8 giờ').max(48, 'Không vượt 48 giờ/tuần (Điều 105 BLLĐ)').default(48),
  min_rest_hours: z.coerce.number().min(12, 'Tối thiểu 12 giờ (Điều 109 BLLĐ)').max(24).default(12),
  max_consecutive_days: z.coerce.number().int().min(1).max(6, 'Tối đa 6 ngày liên tiếp (Điều 111 BLLĐ)').default(6),
  keep_current_overrides: z.boolean().default(true),
  fairness: z.boolean().default(true),
  minimize_changes: z.boolean().default(true),
  seed: z.coerce.number().int().min(1).max(1_000_000_000).default(1),
});

export const autoScheduleSchema = z.object({
  week: isoDate,
  department_id: z.coerce.number().int().positive().optional().nullable(),
  search: z.string().max(100).optional().nullable(),
  demand: z
    .array(
      z.object({
        shift_id: z.coerce.number().int().positive(),
        counts: z.array(z.coerce.number().int().min(0).max(500)).length(7),
      }),
    )
    .max(50),
  options: autoScheduleOptionsSchema.default({
    max_weekly_hours: 48,
    min_rest_hours: 12,
    max_consecutive_days: 6,
    keep_current_overrides: true,
    fairness: true,
    minimize_changes: true,
    seed: 1,
  }),
});
export type AutoScheduleInput = z.infer<typeof autoScheduleSchema>;

export const autoScheduleApplySchema = autoScheduleSchema.extend({
  assignments: z
    .array(scheduleCellRefSchema.extend({ shift_id: z.coerce.number().int().positive().nullable() }))
    .min(1, 'Phương án trống')
    .max(3000),
});
export type AutoScheduleApplyInput = z.infer<typeof autoScheduleApplySchema>;
