'use client';

import { useMemo, useState } from 'react';
import type { CompileResult } from '@/lib/formula';
import type { FormulaComponentKind, PayrollFormulaComponent } from '@/types/payroll-formula';

/**
 * So do phu thuoc dang DAG phan tang (layered), ve bang SVG thuan.
 *
 * Cach xep tang:
 *   - Cot 0: cac bien co san duoc dung (LUONG_CB, NGAY_CONG...)
 *   - Thanh phan chi dung bien -> cot 1
 *   - Thanh phan dung thanh phan khac -> cot = 1 + cot lon nhat cua cac thanh phan no dung
 *     (do dai duong di dai nhat tu bien goc - "longest path layering")
 *   - Thanh phan nam tren chu trinh khong xep tang duoc -> dua vao cot cuoi, to do.
 * Canh di tu trai sang phai: "A -> B" nghia la B dung A, A duoc tinh truoc.
 */

const NODE_W = 168;
const NODE_H = 36;
const COL_GAP = 56;
const ROW_GAP = 14;
const PAD = 12;

type NodeKind = 'variable' | FormulaComponentKind;

const COLORS: Record<NodeKind | 'error', { fill: string; stroke: string; text: string }> = {
  variable: { fill: '#eff6ff', stroke: '#93c5fd', text: '#1d4ed8' },
  earning: { fill: '#ecfdf5', stroke: '#6ee7b7', text: '#047857' },
  deduction: { fill: '#fef2f2', stroke: '#fca5a5', text: '#b91c1c' },
  info: { fill: '#f8fafc', stroke: '#cbd5e1', text: '#334155' },
  error: { fill: '#fff1f2', stroke: '#ef4444', text: '#b91c1c' },
};

interface GraphNode {
  id: string;
  label: string;
  sub: string;
  kind: NodeKind;
  layer: number;
  row: number;
  error: boolean;
}

interface GraphEdge {
  from: string;
  to: string;
  cyclic: boolean;
}

export function DependencyGraph({ components, compiled }: { components: PayrollFormulaComponent[]; compiled: CompileResult }) {
  const [hover, setHover] = useState<string | null>(null);

  const graph = useMemo(() => {
    const active = components.filter((c) => c.is_active);
    const byCode = new Map(compiled.components.map((c) => [c.code, c]));
    const cycle = new Set(compiled.cycle ?? []);

    // Tang cua thanh phan = duong di dai nhat tu bien goc (DFS co nho; gap chu trinh -> danh dau)
    const layer = new Map<string, number>();
    const cyclic = new Set<string>();
    const visiting = new Set<string>();
    const layerOf = (code: string): number => {
      if (layer.has(code)) return layer.get(code)!;
      if (visiting.has(code)) {
        cyclic.add(code);
        return 0;
      }
      visiting.add(code);
      const deps = byCode.get(code)?.components ?? [];
      const l = 1 + Math.max(0, ...deps.map(layerOf));
      visiting.delete(code);
      layer.set(code, l);
      return l;
    };
    active.forEach((c) => layerOf(c.code));
    for (const c of cycle) cyclic.add(c);
    const maxLayer = Math.max(0, ...active.filter((c) => !cyclic.has(c.code)).map((c) => layer.get(c.code) ?? 1));

    const usedVars = [...new Set(active.flatMap((c) => byCode.get(c.code)?.variables ?? []))].sort();
    const nodes: GraphNode[] = usedVars.map((v, i) => ({ id: v, label: v, sub: 'Biến có sẵn', kind: 'variable', layer: 0, row: i, error: false }));
    const rowsPerLayer = new Map<number, number>();
    for (const c of active) {
      const l = cyclic.has(c.code) ? maxLayer + 1 : (layer.get(c.code) ?? 1);
      const row = rowsPerLayer.get(l) ?? 0;
      rowsPerLayer.set(l, row + 1);
      nodes.push({ id: c.code, label: c.code, sub: c.name, kind: c.kind, layer: l, row, error: Boolean(byCode.get(c.code)?.error) });
    }

    const edges: GraphEdge[] = [];
    for (const c of active) {
      const info = byCode.get(c.code);
      for (const v of info?.variables ?? []) edges.push({ from: v, to: c.code, cyclic: false });
      for (const d of info?.components ?? []) edges.push({ from: d, to: c.code, cyclic: cyclic.has(d) && cyclic.has(c.code) });
    }
    return { nodes, edges, inactive: components.length - active.length };
  }, [components, compiled]);

  if (graph.nodes.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">Chưa có thành phần đang sử dụng để vẽ sơ đồ.</p>;
  }

  const pos = new Map(graph.nodes.map((n) => [n.id, { x: PAD + n.layer * (NODE_W + COL_GAP), y: PAD + n.row * (NODE_H + ROW_GAP) }]));
  const width = PAD * 2 + (Math.max(...graph.nodes.map((n) => n.layer)) + 1) * (NODE_W + COL_GAP) - COL_GAP;
  const height = PAD * 2 + (Math.max(...graph.nodes.map((n) => n.row)) + 1) * (NODE_H + ROW_GAP) - ROW_GAP;
  const related = (e: GraphEdge): boolean => hover !== null && (e.from === hover || e.to === hover);

  return (
    <div>
      <div className="overflow-x-auto">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Sơ đồ phụ thuộc giữa biến và thành phần lương" className="max-w-none">
          <defs>
            <marker id="fg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="#94a3b8" />
            </marker>
            <marker id="fg-arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="#4f46e5" />
            </marker>
            <marker id="fg-arrow-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="#ef4444" />
            </marker>
          </defs>

          {graph.edges.map((e, i) => {
            const a = pos.get(e.from);
            const b = pos.get(e.to);
            if (!a || !b) return null;
            const hot = related(e);
            let d: string;
            if (a.x === b.x) {
              // Canh trong cung cot (chu trinh): vong cung ben phai
              const x = a.x + NODE_W;
              const bulge = 28 + Math.abs(a.y - b.y) * 0.15;
              d = `M${x} ${a.y + NODE_H / 2} C${x + bulge} ${a.y + NODE_H / 2}, ${x + bulge} ${b.y + NODE_H / 2}, ${x + 2} ${b.y + NODE_H / 2}`;
            } else {
              const x1 = a.x + NODE_W;
              const y1 = a.y + NODE_H / 2;
              const x2 = b.x - 2;
              const y2 = b.y + NODE_H / 2;
              const mid = (x1 + x2) / 2;
              d = `M${x1} ${y1} C${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
            }
            return (
              <path
                key={i}
                d={d}
                fill="none"
                stroke={e.cyclic ? '#ef4444' : hot ? '#4f46e5' : '#cbd5e1'}
                strokeWidth={hot || e.cyclic ? 1.8 : 1.2}
                strokeDasharray={e.cyclic ? '4 3' : undefined}
                markerEnd={`url(#${e.cyclic ? 'fg-arrow-bad' : hot ? 'fg-arrow-hot' : 'fg-arrow'})`}
                opacity={hover && !hot && !e.cyclic ? 0.35 : 1}
              />
            );
          })}

          {graph.nodes.map((n) => {
            const p = pos.get(n.id)!;
            const c = COLORS[n.error ? 'error' : n.kind];
            const dim = hover !== null && hover !== n.id && !graph.edges.some((e) => related(e) && (e.from === n.id || e.to === n.id));
            return (
              <g
                key={n.id}
                transform={`translate(${p.x} ${p.y})`}
                onMouseEnter={() => setHover(n.id)}
                onMouseLeave={() => setHover(null)}
                opacity={dim ? 0.4 : 1}
                className="cursor-default"
              >
                <title>{`${n.label} — ${n.sub}`}</title>
                <rect width={NODE_W} height={NODE_H} rx={8} fill={c.fill} stroke={c.stroke} strokeWidth={hover === n.id ? 2 : 1} />
                <text x={10} y={15} fontSize={11} fontWeight={600} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" fill={c.text}>
                  {n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}
                </text>
                <text x={10} y={28} fontSize={10} fill="#64748b">
                  {n.sub.length > 28 ? `${n.sub.slice(0, 27)}…` : n.sub}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {(
          [
            ['variable', 'Biến có sẵn'],
            ['earning', 'Thu nhập'],
            ['deduction', 'Khấu trừ'],
            ['info', 'Chỉ hiển thị'],
            ['error', 'Lỗi / phụ thuộc vòng'],
          ] as const
        ).map(([k, label]) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm border" style={{ background: COLORS[k].fill, borderColor: COLORS[k].stroke }} />
            {label}
          </span>
        ))}
        <span>· Mũi tên A → B: B dùng A nên A được tính trước. Di chuột vào một ô để làm nổi bật liên kết.</span>
        {graph.inactive > 0 && <span>· {graph.inactive} thành phần đang tắt không hiển thị.</span>}
      </div>
    </div>
  );
}
