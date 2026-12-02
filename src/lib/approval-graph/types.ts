import type { ApproverType } from '@/types/approval';

/**
 * ============================================================
 * MO HINH SO DO LUONG PHE DUYET (dung chung client + server)
 * ============================================================
 *
 * Mot luong duyet la mot DO THI CO HUONG KHONG CHU TRINH (DAG):
 *
 *   [Bat dau] -> [Buoc duyet] -> <Dieu kien> --Co--> [Buoc duyet] -> [Ket thuc]
 *                                        \--Khong--------------------> [Ket thuc]
 *
 * - start     : diem vao duy nhat, dung 1 canh ra.
 * - approval  : 1 buoc duyet (ai duyet, che do 1 nguoi / tat ca, SLA + xu ly qua han), dung 1 canh ra.
 * - condition : tap luat ket hop AND/OR, dung 2 canh ra gan nhan 'yes' / 'no'.
 * - end       : ket thuc (don duoc duyet), khong co canh ra.
 *
 * Toa do x, y cua nut duoc luu de trinh thiet ke ve lai dung bo cuc.
 * File nay chi chua kieu & hang so (khong phu thuoc server) de UI va bo may dung chung.
 */

export const GRAPH_VERSION = 1;

export const NODE_TYPES = ['start', 'approval', 'condition', 'end'] as const;
export type WorkflowNodeType = (typeof NODE_TYPES)[number];
export const NODE_TYPE_LABELS: Record<WorkflowNodeType, string> = {
  start: 'Bắt đầu',
  approval: 'Bước duyệt',
  condition: 'Điều kiện',
  end: 'Kết thúc',
};

/** Che do duyet khi buoc co nhieu nguoi duyet */
export const APPROVAL_MODES = ['any', 'all'] as const;
export type ApprovalMode = (typeof APPROVAL_MODES)[number];
export const APPROVAL_MODE_LABELS: Record<ApprovalMode, string> = {
  any: 'Một người duyệt là đủ',
  all: 'Tất cả phải duyệt',
};

/** Hanh dong khi buoc duyet qua han SLA */
export const ESCALATION_ACTIONS = ['none', 'notify', 'escalate_manager', 'auto_approve'] as const;
export type EscalationAction = (typeof ESCALATION_ACTIONS)[number];
export const ESCALATION_ACTION_LABELS: Record<EscalationAction, string> = {
  none: 'Không xử lý',
  notify: 'Chỉ gửi nhắc nhở',
  escalate_manager: 'Chuyển lên quản lý của người duyệt',
  auto_approve: 'Tự động duyệt',
};

/** Toan tu so sanh trong luat dieu kien */
export const CONDITION_OPERATORS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains'] as const;
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];
export const OPERATOR_LABELS: Record<ConditionOperator, string> = {
  eq: '=',
  neq: '≠',
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
  in: 'thuộc',
  not_in: 'không thuộc',
  contains: 'chứa',
};

export const COMBINATORS = ['and', 'or'] as const;
export type Combinator = (typeof COMBINATORS)[number];
export const COMBINATOR_LABELS: Record<Combinator, string> = { and: 'VÀ', or: 'HOẶC' };

export type BranchLabel = 'yes' | 'no';
export const BRANCH_LABELS: Record<BranchLabel, string> = { yes: 'Có', no: 'Không' };

/** Gia tri so sanh cua luat: so, chuoi, dung/sai hoac danh sach (cho 'in' / 'not_in') */
export type RuleValue = string | number | boolean | Array<string | number> | null;

export interface ConditionRule {
  /** Khoa truong du lieu trong bo dang ky (vd 'days', 'amount', 'leave_type_id') */
  field: string;
  operator: ConditionOperator;
  value: RuleValue;
}

export interface StartNodeData {
  name: string;
}
export interface EndNodeData {
  name: string;
}

export interface ApprovalNodeData {
  name: string;
  approver_type: ApproverType;
  role_code: string | null;
  user_id: number | null;
  position_id: number | null;
  approval_mode: ApprovalMode;
  /** So gio toi da de xu ly buoc; null = khong gioi han */
  sla_hours: number | null;
  escalation_action: EscalationAction;
  /** Bo qua buoc khi khong xac dinh duoc nguoi duyet (thay vi chuyen Phong Nhan su) */
  allow_self_skip: boolean;
}

export interface ConditionNodeData {
  name: string;
  combinator: Combinator;
  rules: ConditionRule[];
}

interface NodeBase {
  id: string;
  x: number;
  y: number;
}
export interface StartNode extends NodeBase {
  type: 'start';
  data: StartNodeData;
}
export interface EndNode extends NodeBase {
  type: 'end';
  data: EndNodeData;
}
export interface ApprovalNode extends NodeBase {
  type: 'approval';
  data: ApprovalNodeData;
}
export interface ConditionNode extends NodeBase {
  type: 'condition';
  data: ConditionNodeData;
}
export type WorkflowNode = StartNode | EndNode | ApprovalNode | ConditionNode;

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  /** Chi dung cho canh ra tu nut dieu kien */
  branch?: BranchLabel | null;
}

export interface WorkflowGraph {
  version: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

/** Du lieu cua don dung de xet dieu kien (khoa = khoa truong trong bo dang ky) */
export type ApprovalFacts = Record<string, string | number | boolean | null>;

/** 1 nut tren duong di thuc te cua don */
export interface RouteEntry {
  node_id: string;
  type: WorkflowNodeType;
  name: string;
  /** Ket qua cua nut dieu kien */
  result?: BranchLabel;
  /** Mo ta dieu kien (vd "Số ngày nghỉ > 3") de hien thi lai */
  detail?: string;
}

/** 1 loi kiem tra so do; gan voi nut / canh de to sang tren ban ve */
export interface GraphIssue {
  code: string;
  message: string;
  node_id?: string;
  edge_id?: string;
}

export const DEFAULT_APPROVAL_DATA: ApprovalNodeData = {
  name: 'Quản lý trực tiếp',
  approver_type: 'direct_manager',
  role_code: null,
  user_id: null,
  position_id: null,
  approval_mode: 'any',
  sla_hours: null,
  escalation_action: 'none',
  allow_self_skip: true,
};

/** Gioi han de bao ve CSDL / giao dien */
export const MAX_GRAPH_NODES = 60;
export const MAX_RULES_PER_CONDITION = 10;
