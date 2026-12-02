import { describeCondition, evaluateCondition } from './conditions';
import { LIST_OPERATORS, OPERATORS_BY_TYPE, type ConditionFieldDef } from './fields';
import {
  APPROVAL_MODES,
  DEFAULT_APPROVAL_DATA,
  ESCALATION_ACTIONS,
  GRAPH_VERSION,
  MAX_GRAPH_NODES,
  MAX_RULES_PER_CONDITION,
  NODE_TYPES,
  type ApprovalFacts,
  type ApprovalMode,
  type ApprovalNode,
  type ApprovalNodeData,
  type BranchLabel,
  type ConditionNodeData,
  type ConditionRule,
  type GraphIssue,
  type RouteEntry,
  type WorkflowEdge,
  type WorkflowGraph,
  type WorkflowNode,
} from './types';

/**
 * ============================================================
 * THUAT TOAN TREN SO DO LUONG DUYET
 * ============================================================
 *  - validateGraph      : kiem tra so do hop le truoc khi luu (tra ve danh sach loi gan voi nut/canh).
 *  - resolvePath        : di tu Bat dau, xet dieu kien theo du lieu don -> danh sach buoc duyet phai qua.
 *  - linearStepsToGraph : chuyen luong tuyen tinh cu (danh sach buoc) thanh so do tuong duong.
 *  - approvalNodesInOrder: thu tu topo cac buoc duyet (dung de luu ban phan chieu approval_workflow_steps).
 *  - isApprovalStepComplete: dieu kien hoan tat 1 buoc theo che do 'any' / 'all'.
 *  - Ham ho tro uy quyen duyet (xac dinh ai duoc duyet thay ai).
 */

type FieldLookup = (key: string) => ConditionFieldDef | undefined;

// ------------------------------------------------------------------
// Doc / chuan hoa so do tu JSON (CSDL hoac API)
// ------------------------------------------------------------------

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : fallback);
const optId = (v: unknown): number | null => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isInteger(n) || n <= 0 ? null : n;
};
const bool = (v: unknown, fallback: boolean): boolean => (v === undefined || v === null ? fallback : v === true || v === 1 || v === '1' || v === 'true');

function normalizeApprovalData(raw: Record<string, unknown>): ApprovalNodeData {
  const mode = APPROVAL_MODES.includes(raw.approval_mode as ApprovalMode) ? (raw.approval_mode as ApprovalMode) : 'any';
  const esc = ESCALATION_ACTIONS.includes(raw.escalation_action as never) ? (raw.escalation_action as ApprovalNodeData['escalation_action']) : 'none';
  const sla = optId(raw.sla_hours);
  return {
    name: String(raw.name ?? DEFAULT_APPROVAL_DATA.name),
    approver_type: (raw.approver_type as ApprovalNodeData['approver_type']) ?? 'direct_manager',
    role_code: raw.role_code ? String(raw.role_code) : null,
    user_id: optId(raw.user_id),
    position_id: optId(raw.position_id),
    approval_mode: mode,
    sla_hours: sla,
    escalation_action: sla ? esc : 'none',
    allow_self_skip: bool(raw.allow_self_skip, true),
  };
}

/** Chuan hoa so do doc tu JSON (kieu so/boolean tu MySQL, truong thieu...). Tra ve null neu khong phai so do. */
export function parseGraph(input: unknown): WorkflowGraph | null {
  const raw = typeof input === 'string' ? (JSON.parse(input) as unknown) : input;
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as { version?: unknown; nodes?: unknown; edges?: unknown };
  if (!Array.isArray(g.nodes) || !Array.isArray(g.edges)) return null;
  const nodes: WorkflowNode[] = [];
  for (const n of g.nodes as Record<string, unknown>[]) {
    const type = n.type as WorkflowNode['type'];
    if (!NODE_TYPES.includes(type)) continue;
    const base = { id: String(n.id), x: num(n.x, 0), y: num(n.y, 0) };
    const data = (n.data ?? {}) as Record<string, unknown>;
    if (type === 'approval') nodes.push({ ...base, type, data: normalizeApprovalData(data) });
    else if (type === 'condition') {
      nodes.push({
        ...base,
        type,
        data: {
          name: String(data.name ?? 'Điều kiện'),
          combinator: data.combinator === 'or' ? 'or' : 'and',
          rules: Array.isArray(data.rules) ? (data.rules as ConditionRule[]).map((r) => ({ field: String(r.field ?? ''), operator: r.operator, value: r.value ?? null })) : [],
        },
      });
    } else nodes.push({ ...base, type, data: { name: String(data.name ?? (type === 'start' ? 'Bắt đầu' : 'Kết thúc')) } } as WorkflowNode);
  }
  const edges: WorkflowEdge[] = (g.edges as Record<string, unknown>[]).map((e, i) => ({
    id: String(e.id ?? `e${i + 1}`),
    source: String(e.source),
    target: String(e.target),
    branch: e.branch === 'yes' || e.branch === 'no' ? e.branch : null,
  }));
  return { version: num(g.version, GRAPH_VERSION), nodes, edges };
}

// ------------------------------------------------------------------
// Tien ich do thi
// ------------------------------------------------------------------

export function outgoing(graph: WorkflowGraph, nodeId: string): WorkflowEdge[] {
  return graph.edges.filter((e) => e.source === nodeId);
}

export function incoming(graph: WorkflowGraph, nodeId: string): WorkflowEdge[] {
  return graph.edges.filter((e) => e.target === nodeId);
}

function nodeLabel(n: WorkflowNode): string {
  return `“${n.data.name || n.id}”`;
}

/** Tap nut di toi duoc tu `from` theo chieu canh (BFS); `pass` quyet dinh co di tiep qua nut hay khong */
function reachable(graph: WorkflowGraph, from: string[], direction: 'forward' | 'backward', pass: (id: string) => boolean = () => true): Set<string> {
  const seen = new Set<string>(from);
  const queue = [...from];
  while (queue.length) {
    const id = queue.shift() as string;
    if (!pass(id)) continue;
    const next = direction === 'forward' ? outgoing(graph, id).map((e) => e.target) : incoming(graph, id).map((e) => e.source);
    for (const n of next) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

/** Tim 1 nut nam tren chu trinh (DFS 3 mau); null neu do thi khong co chu trinh */
export function findCycleNode(graph: WorkflowGraph): string | null {
  const color = new Map<string, 0 | 1 | 2>(); // 0 = chua tham, 1 = dang tham (tren ngan xep), 2 = xong
  const visit = (id: string): string | null => {
    color.set(id, 1);
    for (const e of outgoing(graph, id)) {
      const c = color.get(e.target) ?? 0;
      if (c === 1) return e.target; // canh quay lui -> co chu trinh
      if (c === 0) {
        const found = visit(e.target);
        if (found) return found;
      }
    }
    color.set(id, 2);
    return null;
  };
  for (const n of graph.nodes) {
    if ((color.get(n.id) ?? 0) === 0) {
      const found = visit(n.id);
      if (found) return found;
    }
  }
  return null;
}

// ------------------------------------------------------------------
// Kiem tra so do
// ------------------------------------------------------------------

function validateRule(rule: ConditionRule, field: ConditionFieldDef | undefined, nodeId: string, index: number): GraphIssue | null {
  const at = `Luật ${index + 1}`;
  if (!rule.field) return { code: 'rule_field', node_id: nodeId, message: `${at}: chưa chọn trường dữ liệu` };
  if (!field) return { code: 'rule_field', node_id: nodeId, message: `${at}: trường “${rule.field}” không áp dụng cho loại đơn này` };
  if (!OPERATORS_BY_TYPE[field.type].includes(rule.operator)) {
    return { code: 'rule_operator', node_id: nodeId, message: `${at}: toán tử không phù hợp với trường “${field.label}”` };
  }
  const empty = rule.value === null || rule.value === '' || (Array.isArray(rule.value) && rule.value.length === 0);
  if (empty) return { code: 'rule_value', node_id: nodeId, message: `${at}: chưa nhập giá trị so sánh cho “${field.label}”` };
  if ((field.type === 'number' || field.type === 'money') && !LIST_OPERATORS.has(rule.operator) && !Number.isFinite(Number(rule.value))) {
    return { code: 'rule_value', node_id: nodeId, message: `${at}: giá trị của “${field.label}” phải là số` };
  }
  return null;
}

function validateApproval(n: ApprovalNode): GraphIssue[] {
  const d = n.data;
  const issues: GraphIssue[] = [];
  const at = `Bước ${nodeLabel(n)}`;
  if (!d.name.trim()) issues.push({ code: 'approval_name', node_id: n.id, message: 'Bước duyệt chưa có tên' });
  if (d.approver_type === 'role' && !d.role_code) issues.push({ code: 'approval_role', node_id: n.id, message: `${at}: chưa chọn vai trò duyệt` });
  if (d.approver_type === 'specific_user' && !d.user_id) issues.push({ code: 'approval_user', node_id: n.id, message: `${at}: chưa chọn người duyệt` });
  if (d.approver_type === 'position' && !d.position_id) issues.push({ code: 'approval_position', node_id: n.id, message: `${at}: chưa chọn chức vụ duyệt` });
  if (d.escalation_action !== 'none' && !d.sla_hours) {
    issues.push({ code: 'approval_sla', node_id: n.id, message: `${at}: cần nhập thời hạn xử lý (giờ) để áp dụng xử lý quá hạn` });
  }
  return issues;
}

/**
 * Kiem tra so do truoc khi luu. Tra ve mang rong neu hop le.
 * `fieldDef` tra cuu dinh nghia truong theo loai don (de kiem tra luat dieu kien).
 */
export function validateGraph(graph: WorkflowGraph, fieldDef: FieldLookup = () => undefined): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  if (graph.nodes.length > MAX_GRAPH_NODES) issues.push({ code: 'too_many_nodes', message: `Sơ đồ tối đa ${MAX_GRAPH_NODES} nút` });
  if (byId.size !== graph.nodes.length) issues.push({ code: 'duplicate_node', message: 'Có hai nút trùng mã định danh' });

  // 1. Dung 1 nut Bat dau, it nhat 1 nut Ket thuc, it nhat 1 buoc duyet
  const starts = graph.nodes.filter((n) => n.type === 'start');
  const ends = graph.nodes.filter((n) => n.type === 'end');
  if (starts.length === 0) issues.push({ code: 'no_start', message: 'Sơ đồ cần có một nút Bắt đầu' });
  if (starts.length > 1) starts.slice(1).forEach((s) => issues.push({ code: 'multiple_start', node_id: s.id, message: 'Sơ đồ chỉ được có một nút Bắt đầu' }));
  if (ends.length === 0) issues.push({ code: 'no_end', message: 'Sơ đồ cần có ít nhất một nút Kết thúc' });
  if (!graph.nodes.some((n) => n.type === 'approval')) issues.push({ code: 'no_approval', message: 'Sơ đồ cần có ít nhất một bước duyệt' });

  // 2. Canh hop le
  const seenPairs = new Set<string>();
  for (const e of graph.edges) {
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (!s || !t) {
      issues.push({ code: 'dangling_edge', edge_id: e.id, message: 'Có đường nối tới nút không tồn tại' });
      continue;
    }
    if (e.source === e.target) issues.push({ code: 'self_loop', edge_id: e.id, node_id: s.id, message: `Nút ${nodeLabel(s)} không được nối với chính nó` });
    if (t.type === 'start') issues.push({ code: 'start_incoming', edge_id: e.id, node_id: t.id, message: 'Không được nối vào nút Bắt đầu' });
    const pair = `${e.source}->${e.target}`;
    if (seenPairs.has(pair)) issues.push({ code: 'duplicate_edge', edge_id: e.id, message: `Nút ${nodeLabel(s)} được nối trùng tới ${nodeLabel(t)}` });
    seenPairs.add(pair);
  }

  // 3. So canh ra theo loai nut + noi dung nut
  for (const n of graph.nodes) {
    const out = outgoing(graph, n.id);
    switch (n.type) {
      case 'start':
      case 'approval':
        if (out.length === 0) issues.push({ code: 'missing_next', node_id: n.id, message: `Nút ${nodeLabel(n)} chưa nối tới bước tiếp theo` });
        if (out.length > 1) {
          issues.push({ code: 'multiple_next', node_id: n.id, message: `Nút ${nodeLabel(n)} chỉ được nối tới một bước tiếp theo (dùng nút Điều kiện để rẽ nhánh)` });
        }
        if (n.type === 'approval') issues.push(...validateApproval(n));
        break;
      case 'condition': {
        const yes = out.filter((e) => e.branch === 'yes');
        const no = out.filter((e) => e.branch === 'no');
        if (yes.length !== 1) issues.push({ code: 'branch_yes', node_id: n.id, message: `Điều kiện ${nodeLabel(n)} cần đúng một nhánh “Có”` });
        if (no.length !== 1) issues.push({ code: 'branch_no', node_id: n.id, message: `Điều kiện ${nodeLabel(n)} cần đúng một nhánh “Không”` });
        if (out.some((e) => e.branch !== 'yes' && e.branch !== 'no')) {
          issues.push({ code: 'branch_label', node_id: n.id, message: `Điều kiện ${nodeLabel(n)} có đường nối chưa gán nhãn Có/Không` });
        }
        if (yes.length === 1 && no.length === 1 && yes[0].target === no[0].target) {
          issues.push({ code: 'branch_same', node_id: n.id, message: `Hai nhánh Có/Không của ${nodeLabel(n)} đang trỏ cùng một nút — điều kiện không có tác dụng` });
        }
        const data = n.data as ConditionNodeData;
        if (data.rules.length === 0) issues.push({ code: 'no_rules', node_id: n.id, message: `Điều kiện ${nodeLabel(n)} chưa có luật nào` });
        if (data.rules.length > MAX_RULES_PER_CONDITION) {
          issues.push({ code: 'too_many_rules', node_id: n.id, message: `Mỗi điều kiện tối đa ${MAX_RULES_PER_CONDITION} luật` });
        }
        data.rules.forEach((r, i) => {
          const issue = validateRule(r, fieldDef(r.field), n.id, i);
          if (issue) issues.push(issue);
        });
        break;
      }
      case 'end':
        if (out.length > 0) issues.push({ code: 'end_outgoing', node_id: n.id, message: 'Nút Kết thúc không được nối tiếp' });
        break;
    }
  }

  if (starts.length !== 1 || ends.length === 0) return issues;
  const start = starts[0];

  // 4. Khong chu trinh (luong duyet khong duoc quay lai buoc truoc)
  const cycleAt = findCycleNode(graph);
  if (cycleAt) {
    const n = byId.get(cycleAt);
    issues.push({ code: 'cycle', node_id: cycleAt, message: `Sơ đồ có vòng lặp quay lại ${n ? nodeLabel(n) : 'một nút'} — luồng duyệt phải đi một chiều` });
    return issues;
  }

  // 5. Khong co nut mo coi (moi nut deu di toi duoc tu Bat dau)
  const fromStart = reachable(graph, [start.id], 'forward');
  for (const n of graph.nodes) {
    if (!fromStart.has(n.id)) issues.push({ code: 'orphan', node_id: n.id, message: `Nút ${nodeLabel(n)} chưa được nối từ nút Bắt đầu` });
  }

  // 6. Moi duong di deu toi Ket thuc
  const toEnd = reachable(graph, ends.map((e) => e.id), 'backward');
  for (const n of graph.nodes) {
    if (fromStart.has(n.id) && !toEnd.has(n.id)) issues.push({ code: 'dead_end', node_id: n.id, message: `Từ nút ${nodeLabel(n)} không đi tới được nút Kết thúc` });
  }

  // 7. Moi nhanh phai qua it nhat 1 buoc duyet: tu Bat dau, di qua cac nut KHONG phai buoc duyet,
  //    neu cham duoc Ket thuc nghia la co nhanh don se ket thuc ma khong ai duyet.
  const withoutApproval = reachable(graph, [start.id], 'forward', (id) => byId.get(id)?.type !== 'approval');
  for (const end of ends) {
    if (withoutApproval.has(end.id)) {
      issues.push({ code: 'branch_without_approval', node_id: end.id, message: 'Có nhánh đi tới Kết thúc mà không qua bước duyệt nào — mỗi nhánh cần ít nhất một bước duyệt' });
    }
  }
  return issues;
}

// ------------------------------------------------------------------
// Tim duong di theo du lieu don
// ------------------------------------------------------------------

export interface ResolvedPath {
  /** Cac buoc duyet se phai qua, theo thu tu */
  steps: ApprovalNode[];
  /** Toan bo nut da di qua (ke ca dieu kien va ket qua) */
  route: RouteEntry[];
  /** Cac canh da di qua (to sang khi mo phong) */
  edge_ids: string[];
  /** Loi neu so do hong (khong ket thuc duoc) */
  error: string | null;
}

/**
 * Duyet so do tu Bat dau:
 *   - Buoc duyet: ghi nhan, di theo canh ra duy nhat.
 *   - Dieu kien : xet luat voi du lieu don -> di nhanh 'yes' hoac 'no'.
 *   - Ket thuc  : dung.
 * Vi dieu kien chi phu thuoc du lieu don (khong doi sau khi gui), duong di duoc xac dinh ngay khi gui don;
 * nho vay nguoi dung thay truoc "Bước 2/3" chinh xac. Gioi han so buoc = so nut de khong lap vo han.
 */
export function resolvePath(graph: WorkflowGraph, facts: ApprovalFacts, fieldDef: FieldLookup): ResolvedPath {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const result: ResolvedPath = { steps: [], route: [], edge_ids: [], error: null };
  const start = graph.nodes.find((n) => n.type === 'start');
  if (!start) return { ...result, error: 'Sơ đồ không có nút Bắt đầu' };
  let current = start as WorkflowNode;

  for (let guard = 0; guard <= graph.nodes.length; guard++) {
    const node = current;
    const entry: RouteEntry = { node_id: node.id, type: node.type, name: node.data.name };
    let edge: WorkflowEdge | undefined;
    if (node.type === 'end') {
      result.route.push(entry);
      return result;
    }
    if (node.type === 'condition') {
      const passed = evaluateCondition(node.data, facts, (k) => fieldDef(k)?.type);
      const branch: BranchLabel = passed ? 'yes' : 'no';
      entry.result = branch;
      entry.detail = describeCondition(node.data, fieldDef);
      edge = outgoing(graph, node.id).find((e) => e.branch === branch);
    } else {
      if (node.type === 'approval') result.steps.push(node);
      edge = outgoing(graph, node.id)[0];
    }
    result.route.push(entry);
    const next: WorkflowNode | undefined = edge ? byId.get(edge.target) : undefined;
    if (!edge || !next) return { ...result, error: `Nút “${node.data.name}” chưa nối tới bước tiếp theo` };
    result.edge_ids.push(edge.id);
    current = next;
  }
  return { ...result, error: 'Sơ đồ có vòng lặp' };
}

// ------------------------------------------------------------------
// Chuyen doi luong tuyen tinh <-> so do
// ------------------------------------------------------------------

/** Bo cuc mac dinh: cot doc chinh giua, moi nut cach nhau 130px (khop voi migration 050) */
export const LAYOUT = { centerX: 320, top: 40, gapY: 130 } as const;

export interface LinearStepLike {
  name: string;
  approver_type: ApprovalNodeData['approver_type'];
  role_code?: string | null;
  user_id?: number | null;
  position_id?: number | null;
  allow_self_skip?: boolean | number;
  approval_mode?: ApprovalMode;
  sla_hours?: number | null;
  escalation_action?: ApprovalNodeData['escalation_action'];
}

/** Luong cu (Buoc 1 -> Buoc 2 -> ...) thanh so do tuong duong: Bat dau -> s1 -> s2 -> ... -> Ket thuc */
export function linearStepsToGraph(steps: LinearStepLike[]): WorkflowGraph {
  const nodes: WorkflowNode[] = [{ id: 'start', type: 'start', x: LAYOUT.centerX, y: LAYOUT.top, data: { name: 'Bắt đầu' } }];
  const edges: WorkflowEdge[] = [];
  let prev = 'start';
  steps.forEach((s, i) => {
    const id = `s${i + 1}`;
    nodes.push({
      id,
      type: 'approval',
      x: LAYOUT.centerX,
      y: LAYOUT.top + (i + 1) * LAYOUT.gapY,
      data: normalizeApprovalData(s as unknown as Record<string, unknown>),
    });
    edges.push({ id: `e_${prev}`, source: prev, target: id, branch: null });
    prev = id;
  });
  nodes.push({ id: 'end', type: 'end', x: LAYOUT.centerX, y: LAYOUT.top + (steps.length + 1) * LAYOUT.gapY, data: { name: 'Kết thúc' } });
  edges.push({ id: `e_${prev}`, source: prev, target: 'end', branch: null });
  return { version: GRAPH_VERSION, nodes, edges };
}

/** Cac buoc duyet theo thu tu topo (Kahn; hoa nhau thi nut o tren/ben trai truoc) */
export function approvalNodesInOrder(graph: WorkflowGraph): ApprovalNode[] {
  const indeg = new Map(graph.nodes.map((n) => [n.id, 0]));
  for (const e of graph.edges) if (indeg.has(e.target)) indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
  const byPos = (a: WorkflowNode, b: WorkflowNode): number => a.y - b.y || a.x - b.x;
  const ready = graph.nodes.filter((n) => indeg.get(n.id) === 0).sort(byPos);
  const order: WorkflowNode[] = [];
  while (ready.length) {
    const n = ready.shift() as WorkflowNode;
    order.push(n);
    for (const e of outgoing(graph, n.id)) {
      const d = (indeg.get(e.target) ?? 0) - 1;
      indeg.set(e.target, d);
      const t = graph.nodes.find((x) => x.id === e.target);
      if (d === 0 && t) {
        ready.push(t);
        ready.sort(byPos);
      }
    }
  }
  return order.filter((n): n is ApprovalNode => n.type === 'approval');
}

// ------------------------------------------------------------------
// Hoan tat buoc theo che do duyet
// ------------------------------------------------------------------

/**
 * Buoc da hoan tat chua?
 *  - 'any': chi can 1 nguoi dong y.
 *  - 'all': moi nguoi duyet GOC cua buoc deu da dong y; rieng nguoi duoc them vao do qua han
 *           (chuyen cap tren) dong y thi buoc hoan tat ngay (cap tren quyet thay cap duoi).
 */
export function isApprovalStepComplete(
  mode: ApprovalMode,
  originalApprovers: number[],
  approvedBy: number[],
  escalationApprovers: number[] = [],
): boolean {
  if (approvedBy.length === 0) return false;
  if (mode === 'any') return true;
  if (approvedBy.some((u) => escalationApprovers.includes(u))) return true;
  return originalApprovers.every((u) => approvedBy.includes(u));
}

// ------------------------------------------------------------------
// Uy quyen duyet
// ------------------------------------------------------------------

export interface DelegationLike {
  from_user_id: number;
  to_user_id: number;
  start_date: string;
  end_date: string;
  /** null / rong = moi loai don */
  request_types: string[] | null;
  is_active: boolean | number;
}

/** Uy quyen co hieu luc vao ngay `today` (YYYY-MM-DD) cho loai don `type` khong */
export function isDelegationEffective(d: DelegationLike, type: string | null, today: string): boolean {
  if (!bool(d.is_active, false)) return false;
  if (d.start_date.slice(0, 10) > today || d.end_date.slice(0, 10) < today) return false;
  return !type || !d.request_types || d.request_types.length === 0 || d.request_types.includes(type);
}

/**
 * Nguoi dung `actorId` duoc quyet dinh thay ai trong so nguoi duyet con dang cho `pendingApprovers`?
 * Tra ve id nguoi duyet goc (uu tien chinh minh), hoac null neu khong co tham quyen.
 * Khong ho tro uy quyen bac cau (A -> B -> C) de tranh chuyen quyen ngoai y muon.
 */
export function resolveActingApprover(
  actorId: number,
  pendingApprovers: number[],
  delegations: DelegationLike[],
  type: string,
  today: string,
): number | null {
  if (pendingApprovers.includes(actorId)) return actorId;
  const from = delegations.find(
    (d) => d.to_user_id === actorId && pendingApprovers.includes(d.from_user_id) && isDelegationEffective(d, type, today),
  );
  return from ? from.from_user_id : null;
}

/** Nguoi duoc uy quyen cua tung nguoi duyet (de gui thong bao / hien trong Hop duyet) */
export function delegatesOf(approvers: number[], delegations: DelegationLike[], type: string, today: string): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (const d of delegations) {
    if (!approvers.includes(d.from_user_id) || !isDelegationEffective(d, type, today)) continue;
    if (approvers.includes(d.to_user_id)) continue; // nguoi duoc uy quyen da la nguoi duyet
    map.set(d.from_user_id, [...(map.get(d.from_user_id) ?? []), d.to_user_id]);
  }
  return map;
}
