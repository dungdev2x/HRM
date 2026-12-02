import type { ProcessAssigneeType } from '@/types/process';

/**
 * ============================================================
 * MO HINH SO DO QUY TRINH (dung chung client + server)
 * ============================================================
 *
 *   [Bat dau] -> [Viec can lam] -> <Phe duyet> --Duyet--> [Viec can lam] -> [Ket thuc]
 *                     ^                  |
 *                     +----Tu choi-------+   (vong lam lai chi duoc phep qua nhanh tu choi)
 *
 * - start    : diem vao duy nhat, dung 1 canh ra ('next').
 * - task     : viec can lam, dung 1 canh ra ('next').
 * - approval : phe duyet, dung 1 canh 'approved' va toi da 1 canh 'rejected'.
 *              Khong co canh 'rejected' -> tu choi ket thuc phieu (bi tu choi).
 * - end      : ket thuc, khong co canh ra; outcome = completed / rejected.
 *
 * Toa do x, y (goc tren trai cua nut) duoc luu de trinh thiet ke ve lai dung bo cuc.
 */

export const PROCESS_GRAPH_VERSION = 1;

export const PROCESS_NODE_TYPES = ['start', 'task', 'approval', 'end'] as const;
export type ProcessNodeType = (typeof PROCESS_NODE_TYPES)[number];

export const PROCESS_NODE_TYPE_LABELS: Record<ProcessNodeType, string> = {
  start: 'Bắt đầu',
  task: 'Việc cần làm',
  approval: 'Phê duyệt',
  end: 'Kết thúc',
};

/** Nhanh cua canh: tiep theo (start / task), duyet / tu choi (approval) */
export const PROCESS_EDGE_BRANCHES = ['next', 'approved', 'rejected'] as const;
export type ProcessEdgeBranch = (typeof PROCESS_EDGE_BRANCHES)[number];

export const PROCESS_EDGE_BRANCH_LABELS: Record<ProcessEdgeBranch, string> = {
  next: 'Tiếp theo',
  approved: 'Duyệt',
  rejected: 'Từ chối',
};

/** Ket qua cua nut ket thuc */
export const PROCESS_END_OUTCOMES = ['completed', 'rejected'] as const;
export type ProcessEndOutcome = (typeof PROCESS_END_OUTCOMES)[number];

export const PROCESS_END_OUTCOME_LABELS: Record<ProcessEndOutcome, string> = {
  completed: 'Hoàn thành',
  rejected: 'Từ chối',
};

/** Cau hinh 1 buoc (nut task / approval) */
export interface ProcessStepConfig {
  description: string | null;
  checklist: string | null;
  assignee_type: ProcessAssigneeType;
  assignee_role: string | null;
  assignee_user_id: number | null;
  duration_days: number;
  is_required: boolean;
}

/** Du lieu nut: ten + cau hinh buoc (task / approval) hoac ket qua (end) */
export interface ProcessNodeData extends Partial<ProcessStepConfig> {
  name: string;
  outcome?: ProcessEndOutcome;
}

export interface ProcessGraphNode {
  id: string;
  type: ProcessNodeType;
  x: number;
  y: number;
  data: ProcessNodeData;
}

export interface ProcessGraphEdge {
  id: string;
  source: string;
  target: string;
  branch: ProcessEdgeBranch;
}

export interface ProcessGraph {
  version: number;
  nodes: ProcessGraphNode[];
  edges: ProcessGraphEdge[];
}

/** Loi kiem tra so do, gan voi nut / canh de giao dien danh dau */
export interface ProcessGraphIssue {
  nodeId?: string;
  edgeId?: string;
  message: string;
}

export const MAX_PROCESS_STEPS = 50;

export const DEFAULT_STEP_CONFIG: ProcessStepConfig = {
  description: null,
  checklist: null,
  assignee_type: 'role',
  assignee_role: null,
  assignee_user_id: null,
  duration_days: 1,
  is_required: true,
};
