import { defaultProcessGraph, type ProcessGraph } from '@/lib/process-graph';
import type { ProcessTemplateWithSteps } from '@/types/process';
import type { DesignerMeta } from './ProcessDesigner';

/** Chuyen mau quy trinh (DB) sang du lieu cho trinh thiet ke so do */
export function toEditorData(t: ProcessTemplateWithSteps): { meta: DesignerMeta; graph: ProcessGraph } {
  return {
    meta: {
      code: t.code,
      name: t.name,
      category: t.category,
      description: t.description ?? '',
      color: t.color ?? '',
      is_active: Boolean(t.is_active),
    },
    graph: t.graph ?? defaultProcessGraph(),
  };
}
