'use client';

import { Handle, MarkerType, Position, type Edge, type Node, type NodeProps } from '@xyflow/react';
import { createContext, useContext } from 'react';
import {
  NODE_WIDTH,
  PROCESS_EDGE_BRANCH_LABELS,
  PROCESS_NODE_TYPE_LABELS,
  type NodeRunStatus,
  type ProcessEdgeBranch,
  type ProcessGraph,
  type ProcessGraphNode,
  type ProcessNodeData,
  type ProcessNodeType,
} from '@/lib/process-graph';

/* ------------------------------------------------------------------ */
/* Kieu du lieu tren khung ve                                          */
/* ------------------------------------------------------------------ */

export type FlowNodeData = ProcessNodeData & Record<string, unknown>;
export type FlowNode = Node<FlowNodeData, ProcessNodeType>;
export type FlowEdge = Edge<{ branch: ProcessEdgeBranch } & Record<string, unknown>>;

/** Thong tin dung chung cho cac nut (tranh nhoi vao data cua tung nut) */
export interface FlowDisplay {
  /** Loi kiem tra theo nut */
  issues: Record<string, string[]>;
  /** Dong phu: nguoi phu trach · thoi han */
  subtitle: (n: { type: ProcessNodeType; data: ProcessNodeData; id: string }) => string;
  /** Trang thai chay (xem phieu) */
  run?: { nodes: Record<string, NodeRunStatus>; visits: Record<string, number> };
  /** Cac cong ra da noi ('nodeId:branch') - an nhan chu canh cong da noi */
  connected?: Set<string>;
  readonly?: boolean;
}

export const FlowDisplayContext = createContext<FlowDisplay>({ issues: {}, subtitle: () => '' });

/* ------------------------------------------------------------------ */
/* Chuyen doi so do <-> React Flow                                     */
/* ------------------------------------------------------------------ */

const EDGE_COLORS: Record<ProcessEdgeBranch, string> = { next: '#94a3b8', approved: '#10b981', rejected: '#ef4444' };

/** Kieu hien thi canh theo nhanh (+ lam mo khi xem phieu ma canh chua di qua) */
export function edgeVisual(branch: ProcessEdgeBranch, opts: { traversed?: boolean; dim?: boolean } = {}): Partial<FlowEdge> {
  const color = opts.dim ? 'var(--color-slate-300)' : EDGE_COLORS[branch];
  return {
    type: 'smoothstep',
    label: branch === 'next' ? undefined : PROCESS_EDGE_BRANCH_LABELS[branch],
    labelStyle: { fill: opts.dim ? 'var(--color-slate-400)' : color },
    labelBgPadding: [6, 3],
    labelBgBorderRadius: 6,
    style: {
      stroke: color,
      strokeWidth: opts.traversed ? 2.6 : 1.8,
      strokeDasharray: branch === 'rejected' ? '6 4' : undefined,
    },
    markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
  };
}

/** Canh tu choi quay lui (dich nam phia tren nguon) di vao cong ben phai de ve vong lam lai gon */
export function targetHandleFor(branch: ProcessEdgeBranch, source?: { y: number }, target?: { y: number }): 'in' | 'loop' {
  return branch === 'rejected' && source && target && target.y < source.y ? 'loop' : 'in';
}

export function graphToFlow(
  graph: ProcessGraph,
  opts: { readonly?: boolean; traversed?: Set<string> } = {},
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const nodes: FlowNode[] = graph.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: { x: n.x, y: n.y },
    data: { ...n.data } as FlowNodeData,
    deletable: !opts.readonly && n.type !== 'start',
    draggable: !opts.readonly,
    selectable: !opts.readonly,
    connectable: !opts.readonly,
  }));
  const edges: FlowEdge[] = graph.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.branch,
    targetHandle: targetHandleFor(e.branch, graph.nodes.find((n) => n.id === e.source), graph.nodes.find((n) => n.id === e.target)),
    data: { branch: e.branch },
    ...edgeVisual(e.branch, opts.traversed ? { traversed: opts.traversed.has(e.id), dim: !opts.traversed.has(e.id) } : {}),
    selectable: !opts.readonly,
    deletable: !opts.readonly,
  }));
  return { nodes, edges };
}

export function flowToGraph(nodes: FlowNode[], edges: FlowEdge[]): ProcessGraph {
  return {
    version: 1,
    nodes: nodes.map(
      (n): ProcessGraphNode => ({
        id: n.id,
        type: n.type as ProcessNodeType,
        x: Math.round(n.position.x),
        y: Math.round(n.position.y),
        data: stripData(n.data),
      }),
    ),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      branch: (e.data?.branch ?? e.sourceHandle ?? 'next') as ProcessEdgeBranch,
    })),
  };
}

function stripData(d: FlowNodeData): ProcessNodeData {
  const out: ProcessNodeData = { name: String(d.name ?? '') };
  const keys = ['description', 'checklist', 'assignee_type', 'assignee_role', 'assignee_user_id', 'duration_days', 'is_required', 'outcome'] as const;
  for (const k of keys) if (d[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = d[k];
  return out;
}

/* ------------------------------------------------------------------ */
/* Bieu tuong                                                          */
/* ------------------------------------------------------------------ */

const ICONS: Record<ProcessNodeType, string> = {
  start: 'M8 5.5v13l10-6.5-10-6.5z',
  task: 'M9 5h6M9 3h6a1 1 0 0 1 1 1v1h2a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h2V4a1 1 0 0 1 1-1zM9 12l2 2 4-4',
  approval: 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3zM9 12l2 2 4-4',
  end: 'M5 12l4 4 10-10',
};

export function NodeIcon({ type, className = 'h-4 w-4', rejected }: { type: ProcessNodeType; className?: string; rejected?: boolean }) {
  const d = type === 'end' && rejected ? 'M6 6l12 12M18 6L6 18' : ICONS[type];
  return (
    <svg viewBox="0 0 24 24" fill={type === 'start' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Component nut                                                       */
/* ------------------------------------------------------------------ */

const RUN_STYLES: Partial<Record<NodeRunStatus, string>> = {
  done: 'border-emerald-400 bg-emerald-50',
  in_progress: 'border-blue-500 ring-4 ring-blue-500/25 animate-pulse',
  rejected: 'border-red-400 bg-red-50',
  skipped: 'border-dashed border-slate-300 opacity-70',
  pending: 'border-slate-200 opacity-60',
};

const RUN_BADGE: Partial<Record<NodeRunStatus, { text: string; cls: string }>> = {
  done: { text: 'Hoàn thành', cls: 'bg-emerald-500 text-white' },
  in_progress: { text: 'Đang xử lý', cls: 'bg-blue-500 text-white' },
  rejected: { text: 'Từ chối', cls: 'bg-red-500 text-white' },
  skipped: { text: 'Bỏ qua', cls: 'bg-slate-400 text-white' },
};

function useNodeState(id: string, selected: boolean) {
  const ctx = useContext(FlowDisplayContext);
  const errors = ctx.issues[id] ?? [];
  const run = ctx.run ? (ctx.run.nodes[id] ?? 'pending') : undefined;
  const ring = errors.length ? 'border-red-500 ring-2 ring-red-500/30' : selected ? 'border-brand-500 ring-2 ring-brand-500/30' : '';
  const showLabel = (branch: ProcessEdgeBranch) => !ctx.readonly && !ctx.connected?.has(`${id}:${branch}`);
  return { ctx, errors, run, ring, visits: ctx.run?.visits[id] ?? 0, showLabel };
}

function StepNode({ id, type, data, selected }: NodeProps<FlowNode>) {
  const { ctx, errors, run, ring, visits, showLabel } = useNodeState(id, !!selected);
  const isApproval = type === 'approval';
  const accent = isApproval ? 'bg-violet-50 text-violet-700' : 'bg-brand-100 text-brand-700';
  const badge = run ? RUN_BADGE[run] : undefined;
  return (
    <div
      className={`relative rounded-xl border bg-white px-3 py-2.5 shadow-sm transition-shadow ${run ? (RUN_STYLES[run] ?? '') : 'border-slate-200 hover:shadow-md'} ${ring}`}
      style={{ width: NODE_WIDTH[type] }}
      title={errors.join('\n') || undefined}
    >
      <Handle type="target" position={Position.Top} id="in" />
      <Handle type="target" position={Position.Right} id="loop" isConnectable={false} style={{ top: '28%', opacity: 0, pointerEvents: 'none' }} />
      <div className="flex items-start gap-2.5">
        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accent}`}>
          <NodeIcon type={type} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">{PROCESS_NODE_TYPE_LABELS[type]}</p>
          <p className={`truncate text-sm leading-5 font-semibold ${data.name?.trim() ? 'text-slate-800' : 'text-slate-400 italic'}`}>{data.name?.trim() || 'Chưa đặt tên'}</p>
          <p className="truncate text-xs text-slate-500">{ctx.subtitle({ id, type, data })}</p>
        </div>
      </div>
      {(badge || visits > 1 || (!isApproval && data.is_required === false)) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {badge && <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${badge.cls}`}>{badge.text}</span>}
          {visits > 1 && <span className="rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-700">Lần {visits}</span>}
          {!isApproval && data.is_required === false && <span className="rounded-full bg-slate-100 px-1.5 py-px text-[10px] text-slate-500">Không bắt buộc</span>}
        </div>
      )}
      {errors.length > 0 && (
        <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[11px] font-bold text-white shadow" aria-label={`${errors.length} lỗi`}>
          !
        </span>
      )}
      {isApproval ? (
        <>
          <Handle type="source" position={Position.Bottom} id="approved" className="pf-handle-approved" />
          {showLabel('approved') && <span className="pointer-events-none absolute -bottom-5 left-1/2 ml-2 text-[10px] font-semibold text-emerald-600">Duyệt</span>}
          <Handle type="source" position={Position.Right} id="rejected" className="pf-handle-rejected" />
          {showLabel('rejected') && (
            <span className="pointer-events-none absolute top-1/2 -right-1 translate-x-full -translate-y-[130%] pl-1 text-[10px] font-semibold text-red-500">Từ chối</span>
          )}
        </>
      ) : (
        <Handle type="source" position={Position.Bottom} id="next" />
      )}
    </div>
  );
}

function StartNode({ id, selected }: NodeProps<FlowNode>) {
  const { ring } = useNodeState(id, !!selected);
  return (
    <div className={`flex h-11 items-center justify-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 text-sm font-semibold text-emerald-700 shadow-sm ${ring}`} style={{ width: NODE_WIDTH.start }}>
      <NodeIcon type="start" className="h-3.5 w-3.5" />
      Bắt đầu
      <Handle type="source" position={Position.Bottom} id="next" />
    </div>
  );
}

function EndNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { ring, run } = useNodeState(id, !!selected);
  const rejected = data.outcome === 'rejected';
  const reached = run === 'reached';
  const tone = rejected ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-300 bg-white text-slate-700';
  return (
    <div
      className={`flex h-11 items-center justify-center gap-2 rounded-full border-2 px-3 text-sm font-semibold shadow-sm ${tone} ${run && !reached ? 'opacity-60' : ''} ${reached ? (rejected ? 'ring-4 ring-red-500/25' : 'border-emerald-400 bg-emerald-50 text-emerald-700 ring-4 ring-emerald-500/25') : ''} ${ring}`}
      style={{ width: NODE_WIDTH.end }}
    >
      <Handle type="target" position={Position.Top} id="in" />
      <NodeIcon type="end" rejected={rejected} className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{data.name?.trim() || 'Kết thúc'}</span>
    </div>
  );
}

export const processNodeTypes = { start: StartNode, task: StepNode, approval: StepNode, end: EndNode };
