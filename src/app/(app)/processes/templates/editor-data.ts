import type { ProcessTemplateWithSteps } from '@/types/process';
import type { EditorMeta, EditorStep } from './ProcessTemplateEditor';

/** Chuyen mau quy trinh (DB) sang du lieu cho trinh soan thao */
export function toEditorData(t: ProcessTemplateWithSteps): { meta: EditorMeta; steps: EditorStep[] } {
  return {
    meta: {
      code: t.code,
      name: t.name,
      category: t.category,
      description: t.description ?? '',
      color: t.color ?? '',
      is_active: Boolean(t.is_active),
    },
    steps: t.steps.map((s) => ({
      name: s.name,
      description: s.description ?? '',
      checklist: s.checklist ?? '',
      step_type: s.step_type,
      assignee_type: s.assignee_type,
      assignee_role: s.assignee_role ?? '',
      assignee_user_id: s.assignee_user_id ? String(s.assignee_user_id) : '',
      duration_days: String(s.duration_days),
      is_required: Boolean(s.is_required),
    })),
  };
}
