import { z } from 'zod';
import { bool, optionalDate, optionalId, optionalString, requiredDate, requiredId, requiredString } from '@/lib/validation';
import {
  CHECKLIST_ASSIGNEE_TYPES,
  CHECKLIST_ITEM_STATUSES,
  CHECKLIST_TYPES,
  PROBATION_CRITERIA,
  PROBATION_RECOMMENDATIONS,
} from '@/types/onboarding';

export const checklistTemplateSchema = z.object({
  name: requiredString('Tên mẫu', 200),
  checklist_type: z.enum(CHECKLIST_TYPES, { error: 'Loại danh sách công việc không hợp lệ' }),
  description: optionalString(500),
  is_default: bool(),
  is_active: bool(),
});
export type ChecklistTemplateInput = z.infer<typeof checklistTemplateSchema>;

export const checklistItemTemplateSchema = z.object({
  title: requiredString('Công việc', 255),
  description: optionalString(1000),
  assignee_type: z.enum(CHECKLIST_ASSIGNEE_TYPES, { error: 'Vui lòng chọn người phụ trách' }),
  due_offset_days: z.coerce.number({ error: 'Số ngày phải là số' }).int().min(-365).max(365).default(0),
});
export type ChecklistItemTemplateInput = z.infer<typeof checklistItemTemplateSchema>;

export const moveItemSchema = z.object({ direction: z.enum(['up', 'down']) });
export type MoveItemInput = z.infer<typeof moveItemSchema>;

export const createChecklistSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  checklist_type: z.enum(CHECKLIST_TYPES, { error: 'Loại danh sách công việc không hợp lệ' }),
  template_id: optionalId(),
  reference_date: requiredDate('Ngày mốc'),
});
export type CreateChecklistInput = z.infer<typeof createChecklistSchema>;

export const addChecklistItemSchema = z.object({
  title: requiredString('Công việc', 255),
  description: optionalString(1000),
  assignee_type: z.enum(CHECKLIST_ASSIGNEE_TYPES, { error: 'Vui lòng chọn người phụ trách' }),
  due_date: optionalDate(),
});
export type AddChecklistItemInput = z.infer<typeof addChecklistItemSchema>;

export const updateChecklistItemSchema = z.object({
  status: z.enum(CHECKLIST_ITEM_STATUSES, { error: 'Trạng thái không hợp lệ' }),
  note: optionalString(1000),
});
export type UpdateChecklistItemInput = z.infer<typeof updateChecklistItemSchema>;

const score = z.coerce.number({ error: 'Điểm từ 1 đến 5' }).int().min(1, 'Điểm từ 1 đến 5').max(5, 'Điểm từ 1 đến 5');

export const managerProbationSchema = z
  .object({
    ...Object.fromEntries(PROBATION_CRITERIA.map((c) => [`score_${c.key}`, score])),
    strengths: optionalString(5000),
    improvements: optionalString(5000),
    recommendation: z.enum(PROBATION_RECOMMENDATIONS, { error: 'Vui lòng chọn đề xuất' }),
    extend_until: optionalDate(),
  })
  .refine((d) => d.recommendation !== 'extend' || !!d.extend_until, {
    message: 'Vui lòng chọn ngày gia hạn thử việc',
    path: ['extend_until'],
  });
export type ManagerProbationInput = z.infer<typeof managerProbationSchema> & Record<string, unknown>;

export const probationDecisionSchema = z
  .object({
    hr_decision: z.enum(PROBATION_RECOMMENDATIONS, { error: 'Vui lòng chọn quyết định' }),
    extend_until: optionalDate(),
    hr_note: optionalString(1000),
  })
  .refine((d) => d.hr_decision !== 'extend' || !!d.extend_until, {
    message: 'Vui lòng chọn ngày gia hạn thử việc',
    path: ['extend_until'],
  });
export type ProbationDecisionInput = z.infer<typeof probationDecisionSchema>;

export const createProbationReviewSchema = z.object({
  employee_id: requiredId('Nhân viên'),
  reviewer_employee_id: optionalId(),
});
export type CreateProbationReviewInput = z.infer<typeof createProbationReviewSchema>;
