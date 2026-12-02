import { mainPath } from './graph';
import type { ProcessGraph, ProcessGraphNode, ProcessNodeType } from './types';

/** Kich thuoc nut tren khung ve (khop voi component nut) */
export const NODE_WIDTH: Record<ProcessNodeType, number> = { start: 168, end: 168, task: 248, approval: 248 };
export const LAYER_GAP_Y = 130;
export const COLUMN_GAP_X = 310;

/**
 * Tu sap xep tren xuong theo tang:
 * 1. Bo cac canh quay lui (vong lam lai) bang DFS tu nut bat dau.
 * 2. Tang = duong dai nhat tu nut bat dau tren do thi khong chu trinh con lai.
 * 3. Duong chinh (tiep theo / duyet) dat o cot giua; nut nhanh phu xep sang phai theo trong tam nut cha.
 */
export function autoLayoutGraph(graph: ProcessGraph): ProcessGraph {
  const ids = graph.nodes.map((n) => n.id);
  const start = graph.nodes.find((n) => n.type === 'start');
  // Thu tu duyet: nhanh tiep theo / duyet truoc nhanh tu choi
  const rank = (b: string) => (b === 'rejected' ? 1 : 0);
  const outs = new Map<string, typeof graph.edges>();
  for (const id of ids) outs.set(id, graph.edges.filter((e) => e.source === id).sort((a, b) => rank(a.branch) - rank(b.branch)));

  // 1. Phat hien canh quay lui
  const back = new Set<string>();
  const state = new Map<string, 1 | 2>();
  const order: string[] = [];
  const dfs = (id: string) => {
    state.set(id, 1);
    order.push(id);
    for (const e of outs.get(id) ?? []) {
      const s = state.get(e.target);
      if (s === 1) back.add(e.id);
      else if (!s && outs.has(e.target)) dfs(e.target);
    }
    state.set(id, 2);
  };
  if (start) dfs(start.id);
  for (const id of ids) if (!state.has(id)) dfs(id);

  // 2. Tang theo duong dai nhat (Kahn tren canh tien)
  const fwd = graph.edges.filter((e) => !back.has(e.id) && outs.has(e.source) && outs.has(e.target));
  const indeg = new Map(ids.map((id) => [id, 0]));
  for (const e of fwd) indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
  const layer = new Map(ids.map((id) => [id, 0]));
  const queue = order.filter((id) => indeg.get(id) === 0);
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of fwd.filter((x) => x.source === id)) {
      layer.set(e.target, Math.max(layer.get(e.target) ?? 0, (layer.get(id) ?? 0) + 1));
      indeg.set(e.target, (indeg.get(e.target) ?? 0) - 1);
      if (indeg.get(e.target) === 0) queue.push(e.target);
    }
  }

  // 3. Cot: duong chinh = 0, con lai sang phai theo trong tam cot nut cha
  const main = new Set([start?.id, ...mainPath(graph).map((n) => n.id)].filter(Boolean) as string[]);
  // Nut ket thuc cua duong chinh cung nam cot giua
  const lastMain = mainPath(graph).at(-1);
  if (lastMain) {
    const endId = graph.edges.find((e) => e.source === lastMain.id && e.branch !== 'rejected')?.target;
    if (endId) main.add(endId);
  }
  const col = new Map<string, number>();
  const maxLayer = Math.max(0, ...layer.values());
  for (let l = 0; l <= maxLayer; l++) {
    const inLayer = order.filter((id) => layer.get(id) === l);
    const others = inLayer.filter((id) => !main.has(id));
    inLayer.filter((id) => main.has(id)).forEach((id) => col.set(id, 0));
    const bary = (id: string) => {
      const parents = fwd.filter((e) => e.target === id && col.has(e.source)).map((e) => col.get(e.source)!);
      return parents.length ? parents.reduce((a, b) => a + b, 0) / parents.length : 0;
    };
    const sorted = others.map((id, i) => ({ id, b: bary(id), i })).sort((a, b) => a.b - b.b || a.i - b.i);
    let next = 1;
    for (const { id } of sorted) col.set(id, next++);
  }

  const nodes: ProcessGraphNode[] = graph.nodes.map((n) => {
    const c = col.get(n.id) ?? 0;
    return { ...n, x: Math.round(c * COLUMN_GAP_X - NODE_WIDTH[n.type] / 2), y: (layer.get(n.id) ?? 0) * LAYER_GAP_Y };
  });
  return { ...graph, nodes };
}
