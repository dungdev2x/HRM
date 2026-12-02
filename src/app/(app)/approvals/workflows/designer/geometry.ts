import { LAYOUT } from '@/lib/approval-graph/graph';
import type { BranchLabel, WorkflowEdge, WorkflowGraph, WorkflowNode, WorkflowNodeType } from '@/lib/approval-graph/types';

/**
 * Hinh hoc ban ve: (x, y) cua nut la TAM nut. Canh noi tu "cong ra" (day nut) toi "cong vao" (dinh nut)
 * bang duong cong Bezier bac 3 de net ve mem mai, co mui ten o dau.
 */

export interface Size {
  w: number;
  h: number;
}

export const NODE_SIZE: Record<WorkflowNodeType, Size> = {
  start: { w: 160, h: 44 },
  end: { w: 160, h: 44 },
  approval: { w: 232, h: 78 },
  condition: { w: 248, h: 84 },
};

export const GRID = 10;
export const snap = (v: number): number => Math.round(v / GRID) * GRID;

export interface Point {
  x: number;
  y: number;
}

/** Cong ra cua nut: dieu kien co 2 cong (Co ben trai, Khong ben phai), nut khac 1 cong o giua day */
export function outPort(node: WorkflowNode, branch?: BranchLabel | null): Point {
  const s = NODE_SIZE[node.type];
  const bottom = node.y + s.h / 2;
  if (node.type === 'condition') return { x: node.x + (branch === 'no' ? s.w / 4 : -s.w / 4), y: bottom };
  return { x: node.x, y: bottom };
}

export function inPort(node: WorkflowNode): Point {
  return { x: node.x, y: node.y - NODE_SIZE[node.type].h / 2 };
}

/** Do cong: toi thieu 40px, tang theo khoang cach doc (dao chieu khi dich nam phia tren) */
function controlOffset(from: Point, to: Point): number {
  const dy = to.y - from.y;
  return dy > 0 ? Math.max(40, dy / 2) : Math.max(80, Math.abs(dy) / 2 + 60);
}

export function edgePath(from: Point, to: Point): string {
  const c = controlOffset(from, to);
  return `M ${from.x} ${from.y} C ${from.x} ${from.y + c}, ${to.x} ${to.y - c}, ${to.x} ${to.y}`;
}

/** Diem tren duong Bezier tai t (dat nhan Co/Khong o giua canh) */
export function edgePoint(from: Point, to: Point, t = 0.5): Point {
  const c = controlOffset(from, to);
  const p1 = { x: from.x, y: from.y + c };
  const p2 = { x: to.x, y: to.y - c };
  const u = 1 - t;
  return {
    x: u * u * u * from.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * to.x,
    y: u * u * u * from.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * to.y,
  };
}

export function edgeEndpoints(graph: WorkflowGraph, edge: WorkflowEdge): { from: Point; to: Point } | null {
  const s = graph.nodes.find((n) => n.id === edge.source);
  const t = graph.nodes.find((n) => n.id === edge.target);
  if (!s || !t) return null;
  return { from: outPort(s, edge.branch), to: inPort(t) };
}

/** Nut nam duoi diem (toa do the gioi) */
export function nodeAt(graph: WorkflowGraph, p: Point): WorkflowNode | undefined {
  return [...graph.nodes].reverse().find((n) => {
    const s = NODE_SIZE[n.type];
    return Math.abs(p.x - n.x) <= s.w / 2 + 6 && Math.abs(p.y - n.y) <= s.h / 2 + 6;
  });
}

/** Khung bao toan bo so do (de "Vừa khung") */
export function graphBounds(graph: WorkflowGraph): { minX: number; minY: number; maxX: number; maxY: number } {
  if (graph.nodes.length === 0) return { minX: 0, minY: 0, maxX: 640, maxY: 400 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of graph.nodes) {
    const s = NODE_SIZE[n.type];
    minX = Math.min(minX, n.x - s.w / 2);
    maxX = Math.max(maxX, n.x + s.w / 2);
    minY = Math.min(minY, n.y - s.h / 2);
    maxY = Math.max(maxY, n.y + s.h / 2);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Tu sap xep theo tang (layered layout, rut gon tu thuat toan Sugiyama):
 *  1. Tang cua nut = do dai duong di dai nhat tu Bat dau (do thi khong chu trinh).
 *  2. Trong moi tang, sap theo hoanh do trung binh cua nut cha (nhanh Co lech trai, Khong lech phai).
 *  3. Dat nut cach deu, can giua quanh truc LAYOUT.centerX.
 * Nut khong noi tu Bat dau duoc dat o tang cuoi cung.
 */
export function autoLayout(graph: WorkflowGraph): WorkflowGraph {
  const layer = new Map<string, number>();
  const start = graph.nodes.find((n) => n.type === 'start');
  if (start) {
    layer.set(start.id, 0);
    // Relax nhieu lan (toi da so nut) - du cho DAG nho; dung som khi khong con thay doi
    for (let i = 0; i < graph.nodes.length; i++) {
      let changed = false;
      for (const e of graph.edges) {
        const l = layer.get(e.source);
        if (l === undefined) continue;
        if ((layer.get(e.target) ?? -1) < l + 1 && l + 1 <= graph.nodes.length) {
          layer.set(e.target, l + 1);
          changed = true;
        }
      }
      if (!changed) break;
    }
  }
  const maxLayer = Math.max(0, ...layer.values());
  for (const n of graph.nodes) if (!layer.has(n.id)) layer.set(n.id, maxLayer + 1);

  const xOf = new Map(graph.nodes.map((n) => [n.id, n.x]));
  const layers = new Map<number, WorkflowNode[]>();
  for (const n of graph.nodes) layers.set(layer.get(n.id) as number, [...(layers.get(layer.get(n.id) as number) ?? []), n]);
  const spacing = 290;
  const positioned = new Map<string, Point>();
  for (const l of [...layers.keys()].sort((a, b) => a - b)) {
    const nodes = layers.get(l) as WorkflowNode[];
    const score = (n: WorkflowNode): number => {
      const parents = graph.edges.filter((e) => e.target === n.id && positioned.has(e.source));
      if (parents.length === 0) return xOf.get(n.id) ?? 0;
      return parents.reduce((sum, e) => sum + (positioned.get(e.source) as Point).x + (e.branch === 'yes' ? -1 : e.branch === 'no' ? 1 : 0), 0) / parents.length;
    };
    nodes.sort((a, b) => score(a) - score(b));
    nodes.forEach((n, i) => {
      positioned.set(n.id, { x: LAYOUT.centerX + (i - (nodes.length - 1) / 2) * spacing, y: LAYOUT.top + l * LAYOUT.gapY });
    });
  }
  return { ...graph, nodes: graph.nodes.map((n) => ({ ...n, ...(positioned.get(n.id) as Point) })) };
}
