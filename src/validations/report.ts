import { z } from 'zod';
import { bool, optionalString, requiredString } from '@/lib/validation';

const filterValues = z
  .record(z.string(), z.union([z.string(), z.number(), z.null()]))
  .default({})
  .transform((obj) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj)) if (v !== null && v !== '') out[k] = String(v);
    return out;
  });

const columnList = z.array(z.string().min(1).max(60)).max(100);

/** Xem truoc bao cao trong trinh tao */
export const reportPreviewSchema = z.object({
  dataset_key: requiredString('Bộ dữ liệu', 60),
  columns: columnList.default([]),
  filters: filterValues,
  sort_column: optionalString(60),
  sort_direction: z.enum(['asc', 'desc']).default('asc'),
});
export type ReportPreviewInput = z.infer<typeof reportPreviewSchema>;

/** Luu bao cao tu tao */
export const savedReportSchema = reportPreviewSchema.extend({
  name: requiredString('Tên báo cáo', 150),
  description: optionalString(500),
  columns: columnList.min(1, 'Chọn ít nhất 1 cột'),
  is_shared: bool(),
});
export type SavedReportInput = z.infer<typeof savedReportSchema>;
