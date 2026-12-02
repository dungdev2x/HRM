import { PROCESS_ASSIGNEE_TYPES } from '@/types/process';
import {
  DEFAULT_STEP_CONFIG,
  MAX_PROCESS_STEPS,
  PROCESS_EDGE_BRANCHES,
  PROCESS_GRAPH_VERSION,
  PROCESS_NODE_TYPES,
  type ProcessEdgeBranch,
  type ProcessGraph,
  type ProcessGraphEdge,
  type ProcessGraphIssue,
  type ProcessGraphNode,
  type ProcessStepConfig,
} from './types';

/* ------------------------------------------------------------------ */
/* Truy van co ban                                                     */
/* ------------------------------------------------------------------ */

export function isStepNode(n: Pick<ProcessGraphNode, 'type'>): boolean {
  return n.type === 'task' || n.type === 'approval';
}

export function findNode(graph: ProcessGraph, id: string): ProcessGraphNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}

export function outgoingEdges(graph: ProcessGraph, nodeId: string): ProcessGraphEdge[] {
  return graph.edges.filter((e) => e.source === nodeId);
}

/** Nut dich theo nhanh (null neu khong co canh) */
export function nextNodeId(graph: ProcessGraph, nodeId: string, branch: ProcessEdgeBranch): string | null {
  return graph.edges.find((e) => e.source === nodeId && e.branch === branch)?.target ?? null;
}

/** Nhanh hop le cho canh ra tu loai nut */
export function branchesFor(type: ProcessGraphNode['type']): ProcessEdgeBranch[] {
  if (type === 'approval') return ['approved', 'rejected'];
  if (type === 'start' || type === 'task') return ['next'];
  return [];
}

/** Cau hinh buoc day du (gia tri mac dinh cho truong thieu) */
export function stepConfig(n: ProcessGraphNode): ProcessStepConfig {
  const d = n.data;
  return {
    description: d.description ?? DEFAULT_STEP_CONFIG.description,
    checklist: d.checklist ?? DEFAULT_STEP_CONFIG.checklist,
    assignee_type: d.assignee_type ?? DEFAULT_STEP_CONFIG.assignee_type,
    assignee_role: d.assignee_role ?? null,
    assignee_user_id: d.assignee_user_id ?? null,
    duration_days: Number(d.duration_days ?? DEFAULT_STEP_CONFIG.duration_days) || 0,
    // Phe duyet luon bat buoc
    is_required: n.type === 'approval' ? true : d.is_required !== false,
  };
}

/** Doc so do tu cot JSON (chuoi hoac doi tuong); khong hop le -> null */
export function parseProcessGraph(value: unknown): ProcessGraph | null {
  let v = value;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object') return null;
  const g = v as Partial<ProcessGraph>;
  if (!Array.isArray(g.nodes) || !Array.isArray(g.edges)) return null;
  return { version: Number(g.version ?? PROCESS_GRAPH_VERSION), nodes: g.nodes, edges: g.edges };
}

/* ------------------------------------------------------------------ */
/* Kiem tra hop le                                                     */
/* ------------------------------------------------------------------ */

const label = (n: ProcessGraphNode): string => {
  const name = n.data?.name?.trim();
  if (n.type === 'start') return 'Nút bắt đầu';
  if (n.type === 'end') return name ? `Nút kết thúc “${name}”` : 'Nút kết thúc';
  return name ? `Bước “${name}”` : 'Bước chưa đặt tên';
};

/** Tap nut den duoc tu `from` theo cac canh (tuy chon bo qua nhanh tu choi) */
function reachable(graph: ProcessGraph, from: string, reverse = false): Set<string> {
  const seen = new Set<string>([from]);
  const stack = [from];
  while (stack.length) {
    const id = stack.pop()!;
    for (const e of graph.edges) {
      const [a, b] = reverse ? [e.target, e.source] : [e.source, e.target];
      if (a === id && !seen.has(b)) {
        seen.add(b);
        stack.push(b);
      }
    }
  }
  return seen;
}

/** Tim 1 chu trinh khong di qua canh tu choi (tra ve danh sach nut cua chu trinh) */
function findForwardCycle(graph: ProcessGraph): string[] | null {
  const forward = graph.edges.filter((e) => e.branch !== 'rejected');
  const state = new Map<string, 1 | 2>();
  const path: string[] = [];
  const visit = (id: string): string[] | null => {
    state.set(id, 1);
    path.push(id);
    for (const e of forward) {
      if (e.source !== id) continue;
      const s = state.get(e.target);
      if (s === 1) return path.slice(path.indexOf(e.target));
      if (!s) {
        const c = visit(e.target);
        if (c) return c;
      }
    }
    path.pop();
    state.set(id, 2);
    return null;
  };
  for (const n of graph.nodes) {
    if (!state.has(n.id)) {
      const c = visit(n.id);
      if (c) return c;
    }
  }
  return null;
}

/**
 * Kiem tra so do quy trinh. Tra ve danh sach loi (rong = hop le).
 * Quy tac: 1 nut bat dau; >= 1 nut ket thuc; moi nut den duoc tu bat dau va di toi duoc ket thuc;
 * task 1 canh ra; approval 1 canh 'approved' + toi da 1 'rejected';
 * chu trinh chi duoc phep khi di qua nhanh tu choi; cac truong bat buoc cua buoc.
 */
export function validateProcessGraph(graph: ProcessGraph): ProcessGraphIssue[] {
  const issues: ProcessGraphIssue[] = [];
  const nodes = graph.nodes ?? [];
  const edges = graph.edges ?? [];
  const byId = new Map<string, ProcessGraphNode>();

  for (const n of nodes) {
    if (!n.id || byId.has(n.id)) {
      issues.push({ nodeId: n.id, message: `Mã nút bị trùng hoặc trống (${n.id || '?'})` });
      continue;
    }
    if (!(PROCESS_NODE_TYPES as readonly string[]).includes(n.type)) {
      issues.push({ nodeId: n.id, message: `Loại nút không hợp lệ (${String(n.type)})` });
      continue;
    }
    byId.set(n.id, n);
  }

  const starts = nodes.filter((n) => n.type === 'start');
  const ends = nodes.filter((n) => n.type === 'end');
  const steps = nodes.filter(isStepNode);
  if (starts.length === 0) issues.push({ message: 'Quy trình cần đúng 1 nút bắt đầu' });
  if (starts.length > 1) starts.slice(1).forEach((n) => issues.push({ nodeId: n.id, message: 'Quy trình chỉ được có 1 nút bắt đầu' }));
  if (ends.length === 0) issues.push({ message: 'Quy trình cần ít nhất 1 nút kết thúc' });
  if (steps.length === 0) issues.push({ message: 'Quy trình cần ít nhất 1 bước (việc cần làm hoặc phê duyệt)' });
  if (steps.length > MAX_PROCESS_STEPS) issues.push({ message: `Quy trình tối đa ${MAX_PROCESS_STEPS} bước` });

  // Canh: dau / cuoi ton tai, nhanh hop le, khong tu noi, khong vao nut bat dau
  const edgeIds = new Set<string>();
  for (const e of edges) {
    if (!e.id || edgeIds.has(e.id)) issues.push({ edgeId: e.id, message: 'Mã liên kết bị trùng hoặc trống' });
    edgeIds.add(e.id);
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (!s || !t) {
      issues.push({ edgeId: e.id, message: 'Liên kết trỏ tới nút không tồn tại' });
      continue;
    }
    if (!(PROCESS_EDGE_BRANCHES as readonly string[]).includes(e.branch) || !branchesFor(s.type).includes(e.branch)) {
      issues.push({ nodeId: s.id, edgeId: e.id, message: `${label(s)}: nhánh liên kết không hợp lệ` });
    }
    if (e.source === e.target) issues.push({ nodeId: s.id, edgeId: e.id, message: `${label(s)}: không được nối vào chính nó` });
    if (t.type === 'start') issues.push({ nodeId: s.id, edgeId: e.id, message: `${label(s)}: không được nối ngược về nút bắt đầu` });
  }

  // So canh ra theo loai nut
  for (const n of byId.values()) {
    const out = edges.filter((e) => e.source === n.id);
    const count = (b: ProcessEdgeBranch) => out.filter((e) => e.branch === b).length;
    if (n.type === 'start' && out.length !== 1) issues.push({ nodeId: n.id, message: 'Nút bắt đầu phải nối tới đúng 1 bước đầu tiên' });
    if (n.type === 'task') {
      if (out.length === 0) issues.push({ nodeId: n.id, message: `${label(n)}: chưa nối tới bước tiếp theo` });
      else if (out.length > 1) issues.push({ nodeId: n.id, message: `${label(n)}: chỉ được có 1 bước tiếp theo` });
    }
    if (n.type === 'approval') {
      if (count('approved') === 0) issues.push({ nodeId: n.id, message: `${label(n)}: chưa nối nhánh “Duyệt”` });
      if (count('approved') > 1) issues.push({ nodeId: n.id, message: `${label(n)}: chỉ được có 1 nhánh “Duyệt”` });
      if (count('rejected') > 1) issues.push({ nodeId: n.id, message: `${label(n)}: chỉ được có 1 nhánh “Từ chối”` });
    }
    if (n.type === 'end' && out.length > 0) issues.push({ nodeId: n.id, message: `${label(n)}: nút kết thúc không có bước tiếp theo` });
  }

  // Den duoc tu bat dau / di toi duoc ket thuc
  if (starts.length === 1) {
    const fromStart = reachable(graph, starts[0].id);
    for (const n of byId.values()) {
      if (n.type !== 'start' && !fromStart.has(n.id)) issues.push({ nodeId: n.id, message: `${label(n)}: không có đường đi từ nút bắt đầu` });
    }
  }
  if (ends.length > 0) {
    const toEnd = new Set<string>();
    for (const e of ends) reachable(graph, e.id, true).forEach((id) => toEnd.add(id));
    for (const n of byId.values()) {
      if (n.type !== 'end' && !toEnd.has(n.id)) issues.push({ nodeId: n.id, message: `${label(n)}: không có đường đi tới nút kết thúc` });
    }
  }

  // Vong lap chi duoc phep qua nhanh tu choi
  const cycle = findForwardCycle({ ...graph, nodes: [...byId.values()] });
  if (cycle) {
    const n = byId.get(cycle[0]);
    const names = cycle.map((id) => byId.get(id)?.data?.name || id).join(' → ');
    issues.push({ nodeId: n?.id, message: `Vòng lặp không qua nhánh “Từ chối”: ${names}` });
  }

  // Truong bat buoc cua buoc
  for (const n of byId.values()) {
    const name = n.data?.name?.trim() ?? '';
    if (isStepNode(n)) {
      if (!name) issues.push({ nodeId: n.id, message: `${label(n)}: chưa nhập tên bước` });
      else if (name.length > 200) issues.push({ nodeId: n.id, message: `${label(n)}: tên bước tối đa 200 ký tự` });
      const c = stepConfig(n);
      if (!(PROCESS_ASSIGNEE_TYPES as readonly string[]).includes(c.assignee_type)) issues.push({ nodeId: n.id, message: `${label(n)}: cách phân công không hợp lệ` });
      if (c.assignee_type === 'role' && !c.assignee_role) issues.push({ nodeId: n.id, message: `${label(n)}: chưa chọn vai trò phụ trách` });
      if (c.assignee_type === 'user' && !c.assignee_user_id) issues.push({ nodeId: n.id, message: `${label(n)}: chưa chọn người phụ trách` });
      const days = Number(n.data.duration_days ?? 0);
      if (!Number.isInteger(days) || days < 0 || days > 365) issues.push({ nodeId: n.id, message: `${label(n)}: thời hạn phải là số ngày nguyên từ 0 đến 365` });
      if ((c.description?.length ?? 0) > 2000 || (c.checklist?.length ?? 0) > 2000) issues.push({ nodeId: n.id, message: `${label(n)}: mô tả / danh sách kiểm tra tối đa 2000 ký tự` });
    } else if (name.length > 200) {
      issues.push({ nodeId: n.id, message: `${label(n)}: tên tối đa 200 ký tự` });
    }
  }
  return issues;
}

/* ------------------------------------------------------------------ */
/* Duong chinh, thong ke, chuyen doi                                   */
/* ------------------------------------------------------------------ */

/** Duong chinh: tu bat dau theo nhanh tiep theo / duyet toi ket thuc (cac buoc tren duong) */
export function mainPath(graph: ProcessGraph): ProcessGraphNode[] {
  const start = graph.nodes.find((n) => n.type === 'start');
  const out: ProcessGraphNode[] = [];
  const seen = new Set<string>();
  let cur = start ? nextNodeId(graph, start.id, 'next') : null;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const n = findNode(graph, cur);
    if (!n || n.type === 'end' || n.type === 'start') break;
    out.push(n);
    cur = nextNodeId(graph, n.id, n.type === 'approval' ? 'approved' : 'next');
  }
  return out;
}

/** Cac buoc theo thu tu hien thi: duong chinh truoc, sau do cac buoc nhanh phu theo BFS */
export function stepNodesInOrder(graph: ProcessGraph): ProcessGraphNode[] {
  const main = mainPath(graph);
  const seen = new Set(main.map((n) => n.id));
  const rest: ProcessGraphNode[] = [];
  const start = graph.nodes.find((n) => n.type === 'start');
  const queue = start ? [start.id] : [];
  const visited = new Set(queue);
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of graph.edges.filter((x) => x.source === id)) {
      if (visited.has(e.target)) continue;
      visited.add(e.target);
      queue.push(e.target);
      const n = findNode(graph, e.target);
      if (n && isStepNode(n) && !seen.has(n.id)) {
        seen.add(n.id);
        rest.push(n);
      }
    }
  }
  // Nut chua noi (so do nhap) van giu lai
  for (const n of graph.nodes) if (isStepNode(n) && !seen.has(n.id)) rest.push(n);
  return [...main, ...rest];
}

/** So buoc va tong thoi han du kien theo duong chinh */
export function processGraphSummary(graph: ProcessGraph): { step_count: number; main_steps: number; main_days: number; has_branches: boolean } {
  const main = mainPath(graph);
  return {
    step_count: graph.nodes.filter(isStepNode).length,
    main_steps: main.length,
    main_days: main.reduce((s, n) => s + stepConfig(n).duration_days, 0),
    has_branches: graph.edges.some((e) => e.branch === 'rejected'),
  };
}

export interface LinearStepLike extends Partial<ProcessStepConfig> {
  name: string;
  step_type: 'task' | 'approval';
  node_id?: string | null;
}

/** Chuyen danh sach buoc tuan tu (kieu cu) thanh so do tuong duong: Bat dau -> s1 -> ... -> Ket thuc */
export function linearStepsToGraph(steps: LinearStepLike[]): ProcessGraph {
  // Toa do goc tren trai; can giua theo do rong nut (buoc 248, bat dau / ket thuc 168)
  const GAP = 130;
  const ids = steps.map((s, i) => s.node_id || `s${i + 1}`);
  const nodes: ProcessGraphNode[] = [
    { id: 'start', type: 'start', x: -84, y: 0, data: { name: 'Bắt đầu' } },
    ...steps.map((s, i) => ({
      id: ids[i],
      type: s.step_type,
      x: -124,
      y: (i + 1) * GAP,
      data: {
        name: s.name,
        description: s.description ?? null,
        checklist: s.checklist ?? null,
        assignee_type: s.assignee_type ?? 'role',
        assignee_role: s.assignee_role ?? null,
        assignee_user_id: s.assignee_user_id ?? null,
        duration_days: Number(s.duration_days ?? 1),
        is_required: s.step_type === 'approval' ? true : s.is_required !== false,
      },
    })),
    { id: 'end', type: 'end', x: -84, y: (steps.length + 1) * GAP, data: { name: 'Hoàn thành', outcome: 'completed' } },
  ];
  const chain = ['start', ...ids, 'end'];
  const edges: ProcessGraphEdge[] = chain.slice(0, -1).map((id, i) => ({
    id: `e_${id}`,
    source: id,
    target: chain[i + 1],
    branch: i > 0 && steps[i - 1].step_type === 'approval' ? 'approved' : 'next',
  }));
  return { version: PROCESS_GRAPH_VERSION, nodes, edges };
}

/** So do mac dinh cho mau moi */
export function defaultProcessGraph(): ProcessGraph {
  return linearStepsToGraph([{ name: '', step_type: 'task' }]);
}

/* ------------------------------------------------------------------ */
/* Trang thai nut tren phieu (xem lai duong da di)                     */
/* ------------------------------------------------------------------ */

export type NodeRunStatus = 'pending' | 'in_progress' | 'done' | 'skipped' | 'rejected' | 'reached';

export interface RunStepLike {
  node_id: string | null;
  sort_order: number;
  status: 'pending' | 'in_progress' | 'done' | 'skipped' | 'rejected';
}

/**
 * Trang thai tung nut + cac canh da di qua, suy ra tu cac lan kich hoat buoc (theo sort_order).
 * Nut bat dau luon 'reached'; nut ket thuc 'reached' neu phieu da toi nut do.
 */
export function runOverlay(
  graph: ProcessGraph,
  steps: RunStepLike[],
  endNodeId: string | null,
): { nodes: Record<string, NodeRunStatus>; edges: Set<string>; visits: Record<string, number> } {
  const nodes: Record<string, NodeRunStatus> = {};
  const visits: Record<string, number> = {};
  const edges = new Set<string>();
  const start = graph.nodes.find((n) => n.type === 'start');
  if (start) nodes[start.id] = 'reached';
  const ordered = [...steps].filter((s) => s.node_id).sort((a, b) => a.sort_order - b.sort_order);
  const edgeOf = (src: string, branch: ProcessEdgeBranch, tgt: string) =>
    graph.edges.find((e) => e.source === src && e.target === tgt && e.branch === branch) ?? graph.edges.find((e) => e.source === src && e.target === tgt);

  let prev: { node: string; branch: ProcessEdgeBranch } | null = start ? { node: start.id, branch: 'next' } : null;
  for (const s of ordered) {
    const id = s.node_id!;
    nodes[id] = s.status;
    visits[id] = (visits[id] ?? 0) + 1;
    if (prev) {
      const e = edgeOf(prev.node, prev.branch, id);
      if (e) edges.add(e.id);
    }
    const n = findNode(graph, id);
    prev =
      s.status === 'done' || s.status === 'skipped'
        ? { node: id, branch: n?.type === 'approval' ? 'approved' : 'next' }
        : s.status === 'rejected'
          ? { node: id, branch: 'rejected' }
          : null;
  }
  if (endNodeId) {
    nodes[endNodeId] = 'reached';
    if (prev) {
      const e = edgeOf(prev.node, prev.branch, endNodeId);
      if (e) edges.add(e.id);
    }
  }
  return { nodes, edges, visits };
}
