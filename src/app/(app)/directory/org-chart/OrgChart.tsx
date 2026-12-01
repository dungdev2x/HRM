'use client';

import { useState } from 'react';
import type { OrgChartNode } from '@/types/selfservice';

const ZOOM_STEPS = [0.5, 0.65, 0.8, 1, 1.15, 1.3];

/**
 * So do to chuc dang cay ngang (goc o tren).
 * Duong noi ve bang CSS: moi nut con co vach doc phia tren, hang con co vach ngang noi cac anh em.
 */
export function OrgChart({ roots, countLabel }: { roots: OrgChartNode[]; countLabel: string }) {
  const [zoomIdx, setZoomIdx] = useState(3);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    // Mac dinh thu gon tu cap thu 3 tro di de so do khong qua rong
    const set = new Set<string>();
    const walk = (n: OrgChartNode, depth: number): void => {
      if (depth >= 2 && n.children.length) set.add(n.id);
      n.children.forEach((c) => walk(c, depth + 1));
    };
    roots.forEach((r) => walk(r, 0));
    return set;
  });

  const toggle = (id: string): void =>
    setCollapsed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allIds = (nodes: OrgChartNode[]): string[] => nodes.flatMap((n) => (n.children.length ? [n.id, ...allIds(n.children)] : []));
  const zoom = ZOOM_STEPS[zoomIdx];

  if (roots.length === 0) return <p className="card p-10 text-center text-sm text-slate-400">Chưa có dữ liệu</p>;

  return (
    <div className="card" data-tour="org-chart">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2 text-sm">
        <span className="text-slate-500">Thu phóng:</span>
        <button type="button" aria-label="Thu nhỏ" onClick={() => setZoomIdx((i) => Math.max(0, i - 1))} className="h-7 w-7 rounded border border-slate-300 hover:bg-slate-50">
          −
        </button>
        <span className="w-12 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Phóng to" onClick={() => setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))} className="h-7 w-7 rounded border border-slate-300 hover:bg-slate-50">
          +
        </button>
        <button type="button" onClick={() => setZoomIdx(3)} className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-50">
          100%
        </button>
        <span className="mx-2 h-4 border-l border-slate-200" />
        <button type="button" onClick={() => setCollapsed(new Set())} className="text-brand-700 hover:underline">
          Mở rộng tất cả
        </button>
        <button type="button" onClick={() => setCollapsed(new Set(allIds(roots)))} className="text-slate-500 hover:underline">
          Thu gọn tất cả
        </button>
      </div>
      <div className="overflow-auto p-6" style={{ maxHeight: '75vh' }}>
        <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top left', width: 'max-content' }}>
          <ul className="flex gap-10">
            {roots.map((r) => (
              <li key={r.id}>
                <Branch node={r} collapsed={collapsed} onToggle={toggle} countLabel={countLabel} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function NodeCard({ node, countLabel, isCollapsed, onToggle }: { node: OrgChartNode; countLabel: string; isCollapsed: boolean; onToggle: () => void }) {
  return (
    <div className="relative w-52 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-center shadow-sm">
      <p className="truncate text-sm font-semibold text-slate-900" title={node.name}>
        {node.name}
      </p>
      {node.title && (
        <p className="truncate text-xs text-slate-600" title={node.title}>
          {node.title}
        </p>
      )}
      {node.subtitle && <p className="truncate text-[11px] text-slate-400">{node.subtitle}</p>}
      {node.count > 0 && <p className="mt-1 text-[11px] text-slate-500">{node.count} {countLabel}</p>}
      {node.children.length > 0 && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? `Mở ${node.name}` : `Thu gọn ${node.name}`}
          className="absolute -bottom-3 left-1/2 z-10 flex h-6 min-w-6 -translate-x-1/2 items-center justify-center rounded-full border border-slate-300 bg-white px-1.5 text-xs text-slate-600 shadow-sm hover:border-brand-500 hover:text-brand-700"
        >
          {isCollapsed ? `+${node.children.length}` : '−'}
        </button>
      )}
    </div>
  );
}

function Branch({ node, collapsed, onToggle, countLabel }: { node: OrgChartNode; collapsed: Set<string>; onToggle: (id: string) => void; countLabel: string }) {
  const isCollapsed = collapsed.has(node.id);
  const children = isCollapsed ? [] : node.children;
  return (
    <div className="flex flex-col items-center">
      <NodeCard node={node} countLabel={countLabel} isCollapsed={isCollapsed} onToggle={() => onToggle(node.id)} />
      {children.length > 0 && (
        <>
          <div className="h-6 w-px bg-slate-300" />
          <ul className="flex">
            {children.map((c, i) => (
              <li key={c.id} className="relative flex flex-col items-center px-3">
                {/* Vach ngang noi anh em: nua trai / nua phai tuy vi tri */}
                {children.length > 1 && (
                  <span
                    className="absolute top-0 h-px bg-slate-300"
                    style={{ left: i === 0 ? '50%' : 0, right: i === children.length - 1 ? '50%' : 0 }}
                  />
                )}
                <div className="h-5 w-px bg-slate-300" />
                <Branch node={c} collapsed={collapsed} onToggle={onToggle} countLabel={countLabel} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
