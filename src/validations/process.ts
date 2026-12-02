import { z } from 'zod';
import { optionalId, optionalString, requiredId, requiredString } from '@/lib/validation';
import {
  linearStepsToGraph,
  PROCESS_EDGE_BRANCHES,
  PROCESS_END_OUTCOMES,
  PROCESS_GRAPH_VERSION,
  PROCESS_NODE_TYPES,
  stepConfig,
  validateProcessGraph,
  type ProcessGraph,
} from '@/lib/process-graph';
import { PROCESS_ASSIGNEE_TYPES, PROCESS_CATEGORIES, PROCESS_STEP_ACTIONS, PROCESS_STEP_TYPES } from '@/types/process';

/** 1 buoc trong mau quy trinh (thu tu = vi tri trong mang) */
export const processStepSchema = z
  .object({
    name: requiredString('Tên bước', 200),
    description: optionalString(2000),
    checklist: optionalString(2000),
    step_type: z.enum(PROCESS_STEP_TYPES, { error: 'Loại bước không hợp lệ' }),
    assignee_type: z.enum(PROCESS_ASSIGNEE_TYPES, { error: 'Cách phân công không hợp lệ' }),
    assignee_role: optionalString(50),
    assignee_user_id: optionalId(),
    duration_days: z.coerce
      .number({ error: 'Thời hạn phải là số' })
      .int('Thời hạn là số ngày nguyên')
      .min(0, 'Thời hạn không được âm')
      .max(365, 'Thời hạn tối đa 365 ngày'),
    is_required: z.coerce.boolean().default(true),
  })
  .refine((s) => s.assignee_type !== 'role' || !!s.assignee_role, { message: 'Chọn vai trò phụ trách', path: ['assignee_role'] })
  .refine((s) => s.assignee_type !== 'user' || !!s.assignee_user_id, { message: 'Chọn người phụ trách', path: ['assignee_user_id'] })
  // Buoc phe duyet luon bat buoc (khong the bo qua)
  .transform((s) => ({
    ...s,
    assignee_role: s.assignee_type === 'role' ? s.assignee_role : null,
    assignee_user_id: s.assignee_type === 'user' ? s.assignee_user_id : null,
    is_required: s.step_type === 'approval' ? true : s.is_required,
  }));
export type ProcessStepInput = z.infer<typeof processStepSchema>;
/* ------------------------------------------------------------------ */
/* So do quy trinh                                                     */
/* ------------------------------------------------------------------ */

const nodeDataSchema = z.object({
  name: z.string().trim().max(200, 'Tên tối đa 200 ký tự').default(''),
  description: z.string().max(2000).nullish(),
  checklist: z.string().max(2000).nullish(),
  assignee_type: z.enum(PROCESS_ASSIGNEE_TYPES).nullish(),
  assignee_role: z.string().max(50).nullish(),
  assignee_user_id: z.coerce.number().int().positive().nullish(),
  duration_days: z.coerce.number().nullish(),
  is_required: z.boolean().nullish(),
  outcome: z.enum(PROCESS_END_OUTCOMES).nullish(),
});

export const processGraphSchema = z.object(
  {
    version: z.coerce.number().default(PROCESS_GRAPH_VERSION),
    nodes: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(40),
          type: z.enum(PROCESS_NODE_TYPES, { error: 'Loại nút không hợp lệ' }),
          x: z.coerce.number().finite(),
          y: z.coerce.number().finite(),
          data: nodeDataSchema,
        }),
      )
      .max(80, 'Sơ đồ quá nhiều nút'),
    edges: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(60),
          source: z.string().min(1),
          target: z.string().min(1),
          branch: z.enum(PROCESS_EDGE_BRANCHES, { error: 'Nhánh liên kết không hợp lệ' }),
        }),
      )
      .max(200, 'Sơ đồ quá nhiều liên kết'),
  },
  { error: 'Sơ đồ quy trình không hợp lệ' },
);

/** Chuan hoa so do de luu: cau hinh buoc day du, bo truong thua, lam tron toa do */
function normalizeGraph(g: ProcessGraph): ProcessGraph {
  return {
    version: PROCESS_GRAPH_VERSION,
    nodes: g.nodes.map((n) => {
      const base = { id: n.id, type: n.type, x: Math.round(n.x), y: Math.round(n.y) };
      const name = (n.data.name ?? '').trim();
      if (n.type === 'task' || n.type === 'approval') {
        const c = stepConfig(n);
        return {
          ...base,
          data: {
            name,
            ...c,
            description: c.description?.trim() || null,
            checklist: c.checklist?.trim() || null,
            assignee_role: c.assignee_type === 'role' ? c.assignee_role : null,
            assignee_user_id: c.assignee_type === 'user' ? c.assignee_user_id : null,
          },
        };
      }
      if (n.type === 'end') return { ...base, data: { name: name || 'Kết thúc', outcome: n.data.outcome ?? 'completed' } };
      return { ...base, data: { name: name || 'Bắt đầu' } };
    }),
    edges: g.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, branch: e.branch })),
  };
}

/** Tao / sua mau quy trinh kem danh sach buoc */
export const processTemplateSchema = z
  .object({
  code: z
    .string({ error: 'Mã quy trình là bắt buộc' })
    .trim()
    .min(1, 'Mã quy trình là bắt buộc')
    .max(50, 'Mã quy trình tối đa 50 ký tự')
    .regex(/^[A-Za-z0-9_.-]+$/, 'Mã chỉ gồm chữ không dấu, số, dấu gạch')
    .transform((v) => v.toUpperCase()),
  name: requiredString('Tên quy trình', 200),
  category: z.enum(PROCESS_CATEGORIES, { error: 'Nhóm quy trình không hợp lệ' }),
  description: optionalString(2000),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Màu không hợp lệ')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  is_active: z.coerce.boolean().default(true),
  /** So do quy trinh (uu tien). Bo trong + co 'steps' -> chuyen danh sach tuan tu thanh so do. */
  graph: processGraphSchema.optional(),
  steps: z.array(processStepSchema, { error: 'Danh sách bước không hợp lệ' }).max(50, 'Tối đa 50 bước').optional(),
})
  .transform((d, ctx) => {
    const graph: ProcessGraph | null = (d.graph as ProcessGraph | undefined) ?? (d.steps?.length ? linearStepsToGraph(d.steps) : null);
    if (!graph) {
      ctx.addIssue({ code: 'custom', message: 'Quy trình cần ít nhất 1 bước', path: ['graph'] });
      return z.NEVER;
    }
    const issues = validateProcessGraph(graph);
    for (const i of issues) ctx.addIssue({ code: 'custom', message: i.message, path: ['graph'] });
    if (issues.length) return z.NEVER;
    const { steps: _steps, ...rest } = d;
    void _steps;
    return { ...rest, graph: normalizeGraph(graph) };
  });
export type ProcessTemplateInput = z.infer<typeof processTemplateSchema>;

/** Khoi tao phieu quy trinh tu mau */
export const processStartSchema = z.object({
  template_id: requiredId('Mẫu quy trình'),
  title: optionalString(255),
  subject_employee_id: optionalId(),
  note: optionalString(2000),
});
export type ProcessStartInput = z.infer<typeof processStartSchema>;

/** Xu ly buoc dang thuc hien */
export const processStepActionSchema = z
  .object({
    action: z.enum(PROCESS_STEP_ACTIONS, { error: 'Thao tác không hợp lệ' }),
    note: optionalString(1000),
  })
  .refine((d) => d.action !== 'reject' || !!d.note, { message: 'Vui lòng nhập lý do từ chối', path: ['note'] });
export type ProcessStepActionInput = z.infer<typeof processStepActionSchema>;

export const processCancelSchema = z.object({
  reason: requiredString('Lý do hủy', 500),
});
