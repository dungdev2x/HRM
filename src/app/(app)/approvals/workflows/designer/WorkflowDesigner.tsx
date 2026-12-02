'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { buttonClass } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import {
  APPROVAL_MODE_LABELS,
  BRANCH_LABELS,
  DEFAULT_APPROVAL_DATA,
  describeCondition,
  ESCALATION_ACTION_LABELS,
  fieldsFor,
  OPERATORS_BY_TYPE,
  resolvePath,
  validateGraph,
  type ApprovalFacts,
  type ApprovalNodeData,
  type BranchLabel,
  type ConditionFieldDef,
  type GraphIssue,
  type OptionCatalog,
  type WorkflowEdge,
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowNodeType,
} from '@/lib/approval-graph';
import { apiRequest } from '@/lib/client-api';
import type { SelectOption } from '@/types';
import { APPROVAL_REQUEST_TYPE_LABELS, APPROVAL_REQUEST_TYPES, APPROVER_TYPE_LABELS, type ApprovalRequestType } from '@/types/approval';
import { autoLayout, edgeEndpoints, edgePath, edgePoint, graphBounds, inPort, NODE_SIZE, nodeAt, outPort, snap, type Point } from './geometry';
import { EdgeInspector, NodeInspector } from './NodeInspector';
import { SimulationPanel } from './SimulationPanel';

/* ------------------------------------------------------------------ */
/* Kieu & hang so                                                      */
/* ------------------------------------------------------------------ */

export interface WorkflowMeta {
  request_type: ApprovalRequestType;
  name: string;
  description: string;
  condition_min_days: string;
  condition_min_amount: string;
  priority: string;
  is_active: boolean;
}

export interface WorkflowDesignerProps {
  /** undefined = tao moi */
  workflowId?: number;
  initialMeta: WorkflowMeta;
  initialGraph: WorkflowGraph;
  roles: SelectOption[];
  users: SelectOption[];
  positions: SelectOption[];
  catalog: OptionCatalog;
}

type Selection = { kind: 'node' | 'edge'; id: string } | null;
interface View {
  x: number;
  y: number;
  zoom: number;
}
type DragState =
  | { kind: 'node'; id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean }
  | { kind: 'pan'; sx: number; sy: number; view: View }
  | { kind: 'connect'; source: string; branch: BranchLabel | null }
  | null;

const TYPE_OPTIONS: SelectOption[] = APPROVAL_REQUEST_TYPES.map((t) => ({ value: t, label: APPROVAL_REQUEST_TYPE_LABELS[t] }));
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.8;
const clampZoom = (z: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
const DRAG_MIME = 'application/x-hrm-workflow-node';

let idSeq = 0;
function newId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}${idSeq}`;
}

const optionLabel = (options: SelectOption[], value: string | number | null): string | null => {
  if (value === null || value === '') return null;
  const label = options.find((o) => String(o.value) === String(value))?.label;
  return label ? label.replace(/\s*\(.*\)$/, '') : null;
};

/* ------------------------------------------------------------------ */
/* Nut tren ban ve                                                     */
/* ------------------------------------------------------------------ */

const ICONS: Record<WorkflowNodeType, string> = {
  start: 'M8 5v14l11-7z',
  end: 'M5 21V4h9l1 2h5v9h-7l-1-2H7v8z',
  approval: 'M9 12l2 2 4-4m5 2a8 8 0 11-16 0 8 8 0 0116 0z',
  condition: 'M12 3l9 9-9 9-9-9z',
};

function NodeIcon({ type, className = '' }: { type: WorkflowNodeType; className?: string }) {
  const filled = type === 'start' || type === 'end';
  return (
    <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 ${className}`} aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[type]} />
    </svg>
  );
}

interface NodeViewProps {
  node: WorkflowNode;
  selected: boolean;
  issues: GraphIssue[];
  dimmed: boolean;
  highlighted: boolean;
  subtitle: string;
  badges: string[];
  onPointerDown: (e: ReactPointerEvent) => void;
  onPortPointerDown: (e: ReactPointerEvent, branch: BranchLabel | null) => void;
}

function NodeView({ node, selected, issues, dimmed, highlighted, subtitle, badges, onPointerDown, onPortPointerDown }: NodeViewProps) {
  const size = NODE_SIZE[node.type];
  const ring = issues.length ? 'ring-2 ring-red-500' : selected ? 'ring-2 ring-brand-500' : highlighted ? 'ring-2 ring-brand-400 shadow-lg' : '';
  const shape =
    node.type === 'start'
      ? 'rounded-full border-emerald-300 bg-emerald-50 text-emerald-700'
      : node.type === 'end'
        ? 'rounded-full border-slate-300 bg-slate-100 text-slate-700'
        : node.type === 'condition'
          ? 'rounded-2xl border-amber-300 bg-amber-50 text-slate-800'
          : 'rounded-xl border-slate-200 bg-white text-slate-800';
  const pill = node.type === 'start' || node.type === 'end';
  const port = (branch: BranchLabel | null) => {
    const p = outPort(node, branch);
    const tone = branch === 'yes' ? 'bg-emerald-500' : branch === 'no' ? 'bg-red-500' : 'bg-brand-600';
    return (
      <button
        key={branch ?? 'out'}
        type="button"
        title={branch ? `Kéo để nối nhánh “${BRANCH_LABELS[branch]}”` : 'Kéo để nối tới bước tiếp theo'}
        aria-label={branch ? `Nối nhánh ${BRANCH_LABELS[branch]}` : 'Nối tới bước tiếp theo'}
        onPointerDown={(e) => onPortPointerDown(e, branch)}
        className={`absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-white shadow ${tone} hover:scale-125`}
        style={{ left: p.x - (node.x - size.w / 2), top: p.y - (node.y - size.h / 2) }}
      />
    );
  };

  return (
    <div
      data-node-id={node.id}
      onPointerDown={onPointerDown}
      title={issues.map((i) => i.message).join('\n') || undefined}
      className={`absolute cursor-grab border shadow-sm transition-opacity select-none active:cursor-grabbing ${shape} ${ring} ${dimmed ? 'opacity-35' : ''}`}
      style={{ left: node.x - size.w / 2, top: node.y - size.h / 2, width: size.w, height: size.h }}
    >
      {node.type !== 'start' && (
        <span className="absolute top-0 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-slate-400" aria-hidden="true" />
      )}
      {pill ? (
        <div className="flex h-full items-center justify-center gap-2 px-4 text-sm font-semibold">
          <NodeIcon type={node.type} />
          <span className="truncate">{node.data.name}</span>
        </div>
      ) : (
        <div className="flex h-full flex-col justify-center gap-0.5 overflow-hidden px-3 py-2">
          <div className="flex items-center gap-1.5">
            <NodeIcon type={node.type} className={node.type === 'condition' ? 'text-amber-600' : 'text-brand-600'} />
            <span className="truncate text-sm font-semibold">{node.data.name || '(chưa đặt tên)'}</span>
          </div>
          <p className={`text-xs leading-snug text-slate-500 ${node.type === 'condition' ? 'line-clamp-2' : 'truncate'}`}>{subtitle}</p>
          {badges.length > 0 && (
            <div className="flex gap-1 overflow-hidden">
              {badges.map((b) => (
                <span key={b} className="truncate rounded bg-slate-100 px-1.5 text-[10px] font-medium text-slate-600">
                  {b}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {node.type === 'condition' && (
        <>
          <span className="absolute -bottom-5 text-[10px] font-semibold text-emerald-700" style={{ left: size.w / 4 - 8 }}>
            Có
          </span>
          <span className="absolute -bottom-5 text-[10px] font-semibold text-red-700" style={{ left: (size.w * 3) / 4 - 14 }}>
            Không
          </span>
        </>
      )}
      {issues.length > 0 && (
        <span className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
          {issues.length}
        </span>
      )}
      {node.type === 'condition' ? (['yes', 'no'] as const).map((b) => port(b)) : node.type !== 'end' ? port(null) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Trinh thiet ke                                                      */
/* ------------------------------------------------------------------ */

export function WorkflowDesigner({ workflowId, initialMeta, initialGraph, roles, users, positions, catalog }: WorkflowDesignerProps) {
  const router = useRouter();
  const { toast } = useFeedback();
  const [meta, setMeta] = useState<WorkflowMeta>(initialMeta);
  const [graph, setGraph] = useState<WorkflowGraph>(initialGraph);
  const [selection, setSelection] = useState<Selection>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [mode, setMode] = useState<'design' | 'simulate'>('design');
  const [facts, setFacts] = useState<ApprovalFacts>({});
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [metaErrors, setMetaErrors] = useState<Record<string, string[]>>({});
  const [preview, setPreview] = useState<{ from: Point; to: Point } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState>(null);

  const fields: ConditionFieldDef[] = useMemo(() => fieldsFor(meta.request_type), [meta.request_type]);
  const fieldDef = useCallback((key: string) => fields.find((f) => f.key === key), [fields]);
  const liveIssues = useMemo(() => validateGraph(graph, fieldDef), [graph, fieldDef]);
  const issues = checked ? liveIssues : [];
  const simulation = useMemo(() => (mode === 'simulate' ? resolvePath(graph, facts, fieldDef) : null), [mode, graph, facts, fieldDef]);
  const routeNodes = useMemo(() => new Set(simulation?.route.map((r) => r.node_id) ?? []), [simulation]);
  const routeEdges = useMemo(() => new Set(simulation?.edge_ids ?? []), [simulation]);

  const selectedNode = selection?.kind === 'node' ? graph.nodes.find((n) => n.id === selection.id) : undefined;
  const selectedEdge = selection?.kind === 'edge' ? graph.edges.find((e) => e.id === selection.id) : undefined;

  /* ---------------- Toa do ---------------- */

  const toWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = canvasRef.current?.getBoundingClientRect();
      return { x: (clientX - (rect?.left ?? 0) - view.x) / view.zoom, y: (clientY - (rect?.top ?? 0) - view.y) / view.zoom };
    },
    [view],
  );

  const fitView = useCallback((g: WorkflowGraph = graph) => {
    const el = canvasRef.current;
    if (!el) return;
    const b = graphBounds(g);
    const W = el.clientWidth;
    const H = el.clientHeight;
    const zoom = clampZoom(Math.min(1.1, (W - 80) / Math.max(1, b.maxX - b.minX), (H - 80) / Math.max(1, b.maxY - b.minY)));
    setView({ zoom, x: (W - (b.maxX - b.minX) * zoom) / 2 - b.minX * zoom, y: (H - (b.maxY - b.minY) * zoom) / 2 - b.minY * zoom });
  }, [graph]);

  const centerOn = (node: WorkflowNode): void => {
    const el = canvasRef.current;
    if (!el) return;
    setView((v) => ({ ...v, x: el.clientWidth / 2 - node.x * v.zoom, y: el.clientHeight / 2 - node.y * v.zoom }));
  };

  const zoomBy = (factor: number, around?: Point): void => {
    const el = canvasRef.current;
    if (!el) return;
    const cx = around?.x ?? el.clientWidth / 2;
    const cy = around?.y ?? el.clientHeight / 2;
    setView((v) => {
      const zoom = clampZoom(v.zoom * factor);
      // Giu diem duoi con tro dung yen khi phong to / thu nho
      return { zoom, x: cx - ((cx - v.x) / v.zoom) * zoom, y: cy - ((cy - v.y) / v.zoom) * zoom };
    });
  };

  // Vua khung khi mo trinh thiet ke
  useEffect(() => {
    fitView(initialGraph);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cuon chuot: Ctrl/Cmd + cuon = thu phong; cuon thuong = di chuyen ban ve (can listener khong passive)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1, { x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else {
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* ---------------- Thao tac do thi ---------------- */

  const updateNode = (node: WorkflowNode): void => setGraph((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === node.id ? node : n)) }));

  const connect = useCallback((source: string, target: string, branch: BranchLabel | null): void => {
    setGraph((g) => {
      const src = g.nodes.find((n) => n.id === source);
      if (!src) return g;
      const isCondition = src.type === 'condition';
      // Moi cong ra chi co 1 duong noi: thay the duong cu cua cong do
      const edges = g.edges.filter((e) => !(e.source === source && (!isCondition || e.branch === branch)));
      if (!target || target === source) return { ...g, edges };
      return { ...g, edges: [...edges, { id: newId('e'), source, target, branch: isCondition ? (branch ?? 'yes') : null }] };
    });
  }, []);

  function makeNode(type: WorkflowNodeType, at: Point): WorkflowNode {
    const base = { id: newId(type === 'approval' ? 'a' : type === 'condition' ? 'c' : type), x: snap(at.x), y: snap(at.y) };
    switch (type) {
      case 'approval':
        return { ...base, type, data: { ...DEFAULT_APPROVAL_DATA, name: 'Bước duyệt mới' } };
      case 'condition': {
        const first = fields[0];
        return {
          ...base,
          type,
          data: { name: 'Điều kiện', combinator: 'and', rules: first ? [{ field: first.key, operator: OPERATORS_BY_TYPE[first.type][0], value: null }] : [] },
        };
      }
      case 'start':
        return { ...base, type, data: { name: 'Bắt đầu' } };
      case 'end':
        return { ...base, type, data: { name: 'Kết thúc' } };
    }
  }

  /** Them nut; neu dang chon 1 nut con cong ra trong thi tu noi nut moi vao cong do */
  function addNode(type: WorkflowNodeType, at?: Point): void {
    if (type === 'start' && graph.nodes.some((n) => n.type === 'start')) {
      toast('Sơ đồ chỉ có một nút Bắt đầu', 'info');
      return;
    }
    const anchor = selectedNode && selectedNode.type !== 'end' ? selectedNode : undefined;
    let freeBranch: BranchLabel | null | undefined;
    if (anchor) {
      const out = graph.edges.filter((e) => e.source === anchor.id);
      if (anchor.type === 'condition') freeBranch = !out.some((e) => e.branch === 'yes') ? 'yes' : !out.some((e) => e.branch === 'no') ? 'no' : undefined;
      else freeBranch = out.length === 0 ? null : undefined;
    }
    const el = canvasRef.current;
    const position =
      at ??
      (anchor && freeBranch !== undefined
        ? { x: anchor.x + (freeBranch === 'yes' ? -150 : freeBranch === 'no' ? 150 : 0), y: anchor.y + 130 }
        : toWorld((el?.getBoundingClientRect().left ?? 0) + (el?.clientWidth ?? 600) / 2, (el?.getBoundingClientRect().top ?? 0) + (el?.clientHeight ?? 400) / 2));
    const node = makeNode(type, position);
    setGraph((g) => ({ ...g, nodes: [...g.nodes, node] }));
    if (anchor && freeBranch !== undefined && !at) connect(anchor.id, node.id, freeBranch);
    setSelection({ kind: 'node', id: node.id });
    setMode('design');
  }

  const deleteSelection = useCallback((): void => {
    if (!selection) return;
    if (selection.kind === 'edge') {
      setGraph((g) => ({ ...g, edges: g.edges.filter((e) => e.id !== selection.id) }));
    } else {
      const node = graph.nodes.find((n) => n.id === selection.id);
      if (!node || node.type === 'start') return;
      setGraph((g) => ({
        ...g,
        nodes: g.nodes.filter((n) => n.id !== selection.id),
        edges: g.edges.filter((e) => e.source !== selection.id && e.target !== selection.id),
      }));
    }
    setSelection(null);
  }, [selection, graph.nodes]);

  // Phim tat: Delete / Backspace xoa, Esc bo chon (bo qua khi dang go trong o nhap)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable="true"], [role="listbox"], [role="combobox"]') || t.isContentEditable)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection) {
          e.preventDefault();
          deleteSelection();
        }
      } else if (e.key === 'Escape') setSelection(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selection, deleteSelection]);

  /* ---------------- Con tro: keo nut / keo ban ve / noi day ---------------- */

  const capture = (e: ReactPointerEvent): void => {
    try {
      canvasRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* trinh duyet khong ho tro: bo qua */
    }
  };

  const onNodePointerDown = (e: ReactPointerEvent, node: WorkflowNode): void => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelection({ kind: 'node', id: node.id });
    dragRef.current = { kind: 'node', id: node.id, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, moved: false };
    capture(e);
  };

  const onPortPointerDown = (e: ReactPointerEvent, node: WorkflowNode, branch: BranchLabel | null): void => {
    if (e.button !== 0) return;
    e.stopPropagation();
    dragRef.current = { kind: 'connect', source: node.id, branch };
    const from = outPort(node, branch);
    setPreview({ from, to: from });
    capture(e);
  };

  const onCanvasPointerDown = (e: ReactPointerEvent): void => {
    if (e.button !== 0) return;
    setSelection(null);
    dragRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, view };
    capture(e);
  };

  const onCanvasPointerMove = (e: ReactPointerEvent): void => {
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      setView({ ...d.view, x: d.view.x + e.clientX - d.sx, y: d.view.y + e.clientY - d.sy });
    } else if (d.kind === 'node') {
      const dx = (e.clientX - d.sx) / view.zoom;
      const dy = (e.clientY - d.sy) / view.zoom;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      d.moved = true;
      setGraph((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === d.id ? { ...n, x: snap(d.ox + dx), y: snap(d.oy + dy) } : n)) }));
    } else if (d.kind === 'connect') {
      setPreview((p) => (p ? { ...p, to: toWorld(e.clientX, e.clientY) } : p));
    }
  };

  const onCanvasPointerUp = (e: ReactPointerEvent): void => {
    const d = dragRef.current;
    dragRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* da nha */
    }
    if (d?.kind === 'connect') {
      setPreview(null);
      const target = nodeAt(graph, toWorld(e.clientX, e.clientY));
      if (!target || target.id === d.source) return;
      if (target.type === 'start') {
        toast('Không thể nối vào nút Bắt đầu', 'error');
        return;
      }
      connect(d.source, target.id, d.branch);
    }
  };

  /* ---------------- Keo tha tu bang cong cu ---------------- */

  const onDrop = (e: DragEvent): void => {
    const type = e.dataTransfer.getData(DRAG_MIME) as WorkflowNodeType;
    if (!type) return;
    e.preventDefault();
    addNode(type, toWorld(e.clientX, e.clientY));
  };

  /* ---------------- Mo ta nut ---------------- */

  const approverSummary = (d: ApprovalNodeData): string => {
    switch (d.approver_type) {
      case 'role':
        return `Vai trò: ${optionLabel(roles, d.role_code) ?? 'chưa chọn'}`;
      case 'position':
        return `Chức vụ: ${optionLabel(positions, d.position_id) ?? 'chưa chọn'}`;
      case 'specific_user':
        return optionLabel(users, d.user_id) ?? 'Chưa chọn người duyệt';
      default:
        return APPROVER_TYPE_LABELS[d.approver_type];
    }
  };
  const nodeSubtitle = (n: WorkflowNode): string =>
    n.type === 'approval' ? approverSummary(n.data) : n.type === 'condition' ? describeCondition(n.data, fieldDef, catalog) : '';
  const nodeBadges = (n: WorkflowNode): string[] => {
    if (n.type !== 'approval') return [];
    const b: string[] = [];
    if (n.data.approval_mode === 'all') b.push(APPROVAL_MODE_LABELS.all);
    if (n.data.sla_hours) b.push(`SLA ${n.data.sla_hours}h${n.data.escalation_action !== 'none' ? ` · ${ESCALATION_ACTION_LABELS[n.data.escalation_action].split(' ')[0]}` : ''}`);
    return b;
  };
  const issuesOf = (id: string): GraphIssue[] => issues.filter((i) => i.node_id === id);

  /* ---------------- Luu ---------------- */

  async function save(): Promise<void> {
    setChecked(true);
    setFormError(null);
    setMetaErrors({});
    if (!meta.name.trim()) {
      setMetaErrors({ name: ['Vui lòng nhập tên luồng duyệt'] });
      toast('Vui lòng nhập tên luồng duyệt', 'error');
      return;
    }
    if (liveIssues.length) {
      toast(`Sơ đồ còn ${liveIssues.length} lỗi cần sửa trước khi lưu`, 'error');
      const first = graph.nodes.find((n) => n.id === liveIssues.find((i) => i.node_id)?.node_id);
      if (first) {
        setSelection({ kind: 'node', id: first.id });
        centerOn(first);
      }
      return;
    }
    setSaving(true);
    const body = {
      request_type: meta.request_type,
      name: meta.name.trim(),
      description: meta.description.trim() || null,
      condition_min_days: meta.condition_min_days === '' ? null : Number(meta.condition_min_days),
      condition_min_amount: meta.condition_min_amount === '' ? null : Number(meta.condition_min_amount),
      priority: Number(meta.priority || 0),
      is_active: meta.is_active,
      graph,
    };
    const res = await apiRequest<{ id: number }>(workflowId ? `/api/approval-workflows/${workflowId}` : '/api/approval-workflows', workflowId ? 'PUT' : 'POST', body);
    setSaving(false);
    if (!res.success) {
      setFormError(res.error);
      setMetaErrors(res.details ?? {});
      toast(res.error, 'error');
      return;
    }
    toast(res.message ?? 'Đã lưu luồng duyệt', 'success');
    router.push('/approvals/workflows');
    router.refresh();
  }

  const setMetaField = <K extends keyof WorkflowMeta>(key: K, v: WorkflowMeta[K]): void => setMeta((m) => ({ ...m, [key]: v }));
  const metaErr = (key: string) => metaErrors[key]?.map((m) => <p key={m} className="mt-1 text-xs text-red-600">{m}</p>);

  /* ---------------- Giao dien ---------------- */

  const edgeStroke = (e: WorkflowEdge, hasIssue: boolean): { color: string; width: number; marker: string; dash?: string } => {
    if (hasIssue) return { color: 'var(--color-red-500)', width: 2, marker: 'wf-arrow-error' };
    if (selection?.kind === 'edge' && selection.id === e.id) return { color: 'var(--color-brand-600)', width: 2.5, marker: 'wf-arrow-active' };
    if (simulation && routeEdges.has(e.id)) return { color: 'var(--color-brand-600)', width: 3, marker: 'wf-arrow-active' };
    if (simulation) return { color: 'var(--color-slate-300)', width: 1.5, marker: 'wf-arrow', dash: '4 4' };
    return { color: 'var(--color-slate-400)', width: 1.75, marker: 'wf-arrow' };
  };

  const palette: { type: WorkflowNodeType; label: string; hint: string }[] = [
    { type: 'approval', label: 'Bước duyệt', hint: 'Một cấp phê duyệt' },
    { type: 'condition', label: 'Điều kiện', hint: 'Rẽ nhánh Có / Không' },
    { type: 'end', label: 'Kết thúc', hint: 'Đơn được duyệt' },
  ];

  return (
    <div className="space-y-5" data-tour="workflow-editor">
      {formError && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>}

      {/* Thong tin luong */}
      <section className="card space-y-4 p-5">
        <h2 className="text-base font-semibold text-slate-800">Thông tin luồng</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="label">Loại đơn *</label>
            <SelectField
              options={TYPE_OPTIONS}
              value={meta.request_type}
              clearable={false}
              onChange={(v) => {
                setMetaField('request_type', v as ApprovalRequestType);
                setFacts({});
              }}
            />
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="wf-name">
              Tên luồng *
            </label>
            <input id="wf-name" className="input" value={meta.name} maxLength={150} onChange={(e) => setMetaField('name', e.target.value)} />
            {metaErr('name')}
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="wf-desc">
              Mô tả
            </label>
            <input id="wf-desc" className="input" value={meta.description} maxLength={255} onChange={(e) => setMetaField('description', e.target.value)} />
          </div>
          <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4" checked={meta.is_active} onChange={(e) => setMetaField('is_active', e.target.checked)} />
            Đang sử dụng
          </label>
        </div>
        <details className="rounded-lg border border-slate-200 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">Phạm vi áp dụng khi có nhiều luồng cho cùng loại đơn (tùy chọn)</summary>
          <p className="mt-2 text-xs text-slate-500">
            Nên đặt các điều kiện rẽ nhánh ngay trên sơ đồ. Các ngưỡng dưới đây chỉ dùng để chọn giữa nhiều luồng của cùng loại đơn: luồng khớp ngưỡng
            cụ thể hơn được ưu tiên, sau đó tới độ ưu tiên.
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-3">
            <div>
              <label className="label" htmlFor="wf-days">
                Áp dụng khi số ngày từ
              </label>
              <input id="wf-days" className="input" type="number" min={0} step="0.5" value={meta.condition_min_days} onChange={(e) => setMetaField('condition_min_days', e.target.value)} />
              {metaErr('condition_min_days')}
            </div>
            <div>
              <label className="label" htmlFor="wf-amount">
                Áp dụng khi số tiền từ
              </label>
              <input id="wf-amount" className="input" type="number" min={0} value={meta.condition_min_amount} onChange={(e) => setMetaField('condition_min_amount', e.target.value)} />
              {metaErr('condition_min_amount')}
            </div>
            <div>
              <label className="label" htmlFor="wf-priority">
                Độ ưu tiên
              </label>
              <input id="wf-priority" className="input" type="number" min={0} max={1000} value={meta.priority} onChange={(e) => setMetaField('priority', e.target.value)} />
            </div>
          </div>
        </details>
      </section>

      {/* Danh sach loi */}
      {issues.length > 0 && (
        <section className="rounded-xl border border-red-200 bg-red-50 px-4 py-3" role="alert">
          <p className="text-sm font-semibold text-red-700">Sơ đồ còn {issues.length} lỗi cần sửa</p>
          <ul className="mt-1.5 space-y-0.5 text-sm text-red-700">
            {issues.map((i, idx) => {
              const node = i.node_id ? graph.nodes.find((n) => n.id === i.node_id) : undefined;
              return (
                <li key={idx}>
                  {node ? (
                    <button
                      type="button"
                      className="text-left underline-offset-2 hover:underline"
                      onClick={() => {
                        setSelection({ kind: 'node', id: node.id });
                        setMode('design');
                        centerOn(node);
                      }}
                    >
                      • {i.message}
                    </button>
                  ) : (
                    <>• {i.message}</>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {checked && issues.length === 0 && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">Sơ đồ hợp lệ: mọi nhánh đều qua bước duyệt và đi tới Kết thúc.</p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Ban ve */}
        <section className="card flex min-w-0 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5" role="tablist" aria-label="Chế độ">
              {(
                [
                  ['design', 'Thiết kế'],
                  ['simulate', 'Mô phỏng'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${mode === m ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />
            <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => zoomBy(1 / 1.2)} aria-label="Thu nhỏ">
              −
            </button>
            <button type="button" className="w-12 text-center text-xs text-slate-600 tabular-nums" onClick={() => setView((v) => ({ ...v, zoom: 1 }))} title="Về 100%">
              {Math.round(view.zoom * 100)}%
            </button>
            <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => zoomBy(1.2)} aria-label="Phóng to">
              +
            </button>
            <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => fitView()}>
              Vừa khung
            </button>
            <button
              type="button"
              className={buttonClass('ghost', 'sm')}
              onClick={() => {
                const next = autoLayout(graph);
                setGraph(next);
                fitView(next);
              }}
            >
              Tự sắp xếp
            </button>
            <button type="button" className={`${buttonClass('secondary', 'sm')} ml-auto`} onClick={() => setChecked(true)}>
              Kiểm tra sơ đồ
            </button>
          </div>

          <div
            ref={canvasRef}
            className="relative h-[560px] touch-none overflow-hidden bg-slate-50 lg:h-[640px]"
            style={{
              backgroundImage: 'radial-gradient(var(--color-slate-300) 1px, transparent 1px)',
              backgroundSize: `${20 * view.zoom}px ${20 * view.zoom}px`,
              backgroundPosition: `${view.x}px ${view.y}px`,
            }}
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerUp}
            onPointerCancel={onCanvasPointerUp}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(DRAG_MIME)) e.preventDefault();
            }}
            onDrop={onDrop}
            aria-label="Sơ đồ luồng duyệt"
            role="application"
          >
            {/* Bang cong cu */}
            <div className="absolute top-3 left-3 z-10 w-40 space-y-1.5 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-sm" onPointerDown={(e) => e.stopPropagation()}>
              <p className="px-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Thêm nút</p>
              {palette.map((p) => (
                <button
                  key={p.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_MIME, p.type);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => addNode(p.type)}
                  className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-left hover:border-brand-300 hover:bg-brand-50"
                  title="Bấm để thêm (nối tiếp nút đang chọn) hoặc kéo thả vào sơ đồ"
                >
                  <NodeIcon type={p.type} className={p.type === 'condition' ? 'text-amber-600' : p.type === 'end' ? 'text-slate-500' : 'text-brand-600'} />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-700">{p.label}</span>
                    <span className="block truncate text-[10px] text-slate-400">{p.hint}</span>
                  </span>
                </button>
              ))}
            </div>

            {/* The gioi (toa do so do) */}
            <div className="absolute top-0 left-0" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`, transformOrigin: '0 0' }}>
              <svg className="absolute top-0 left-0 overflow-visible" width="1" height="1" aria-hidden="true">
                <defs>
                  {(
                    [
                      ['wf-arrow', 'var(--color-slate-400)'],
                      ['wf-arrow-active', 'var(--color-brand-600)'],
                      ['wf-arrow-error', 'var(--color-red-500)'],
                    ] as const
                  ).map(([id, color]) => (
                    <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: color }} />
                    </marker>
                  ))}
                </defs>
                {graph.edges.map((e) => {
                  const pts = edgeEndpoints(graph, e);
                  if (!pts) return null;
                  const d = edgePath(pts.from, pts.to);
                  const st = edgeStroke(e, issues.some((i) => i.edge_id === e.id));
                  const label = e.branch ? edgePoint(pts.from, pts.to, 0.45) : null;
                  return (
                    <g key={e.id}>
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                        onPointerDown={(ev) => {
                          ev.stopPropagation();
                          setSelection({ kind: 'edge', id: e.id });
                        }}
                      />
                      <path d={d} fill="none" style={{ stroke: st.color }} strokeWidth={st.width} strokeDasharray={st.dash} markerEnd={`url(#${st.marker})`} pointerEvents="none" />
                      {label && (
                        <g transform={`translate(${label.x} ${label.y})`} pointerEvents="none">
                          <rect x={-24} y={-10} width={48} height={20} rx={10} style={{ fill: e.branch === 'yes' ? 'var(--color-emerald-50)' : 'var(--color-red-50)', stroke: e.branch === 'yes' ? 'var(--color-emerald-300)' : 'var(--color-red-300)' }} />
                          <text textAnchor="middle" dy="0.35em" fontSize="11" fontWeight={600} style={{ fill: e.branch === 'yes' ? 'var(--color-emerald-700)' : 'var(--color-red-700)' }}>
                            {BRANCH_LABELS[e.branch as BranchLabel]}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
                {preview && <path d={edgePath(preview.from, preview.to)} fill="none" style={{ stroke: 'var(--color-brand-500)' }} strokeWidth={2} strokeDasharray="6 4" pointerEvents="none" />}
              </svg>

              {graph.nodes.map((n) => (
                <NodeView
                  key={n.id}
                  node={n}
                  selected={selection?.kind === 'node' && selection.id === n.id}
                  issues={issuesOf(n.id)}
                  dimmed={!!simulation && !simulation.error && !routeNodes.has(n.id)}
                  highlighted={!!simulation && routeNodes.has(n.id)}
                  subtitle={nodeSubtitle(n)}
                  badges={nodeBadges(n)}
                  onPointerDown={(e) => onNodePointerDown(e, n)}
                  onPortPointerDown={(e, branch) => onPortPointerDown(e, n, branch)}
                />
              ))}
            </div>

            <p className="pointer-events-none absolute right-3 bottom-2 text-[11px] text-slate-400">
              Kéo nền để di chuyển · Ctrl + cuộn để phóng to · Delete để xóa
            </p>
          </div>
        </section>

        {/* Bang thuoc tinh / mo phong */}
        <aside className="card h-fit p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          {mode === 'simulate' ? (
            <SimulationPanel graph={graph} fields={fields} catalog={catalog} facts={facts} onChangeFacts={setFacts} result={simulation} />
          ) : selectedNode ? (
            <NodeInspector
              key={selectedNode.id}
              graph={graph}
              node={selectedNode}
              issues={issuesOf(selectedNode.id)}
              onChangeNode={updateNode}
              onConnect={connect}
              onDelete={deleteSelection}
              roles={roles}
              users={users}
              positions={positions}
              fields={fields}
              catalog={catalog}
            />
          ) : selectedEdge ? (
            <EdgeInspector
              graph={graph}
              edge={selectedEdge}
              onChange={(edge) => setGraph((g) => ({ ...g, edges: g.edges.map((e) => (e.id === edge.id ? edge : e)) }))}
              onDelete={deleteSelection}
            />
          ) : (
            <div className="space-y-3 text-sm text-slate-600">
              <h3 className="text-sm font-semibold text-slate-800">Hướng dẫn</h3>
              <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed">
                <li>Thêm <b>Bước duyệt</b>, <b>Điều kiện</b> hoặc <b>Kết thúc</b> từ bảng bên trái sơ đồ (bấm hoặc kéo thả).</li>
                <li>Kéo từ chấm tròn ở đáy nút tới nút khác để nối. Nút điều kiện có hai chấm: xanh = nhánh “Có”, đỏ = nhánh “Không”.</li>
                <li>Bấm vào một nút để chỉnh người duyệt, chế độ duyệt, thời hạn xử lý hoặc các luật điều kiện.</li>
                <li>Chuyển sang <b>Mô phỏng</b>, nhập dữ liệu một đơn mẫu để xem đơn sẽ đi qua những bước nào.</li>
              </ol>
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <p className="font-medium text-slate-700">Tổng quan</p>
                <p className="mt-1">
                  {graph.nodes.filter((n) => n.type === 'approval').length} bước duyệt · {graph.nodes.filter((n) => n.type === 'condition').length} điều kiện ·{' '}
                  {graph.edges.length} đường nối
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={saving} className={buttonClass('primary')}>
          {saving ? 'Đang lưu...' : 'Lưu luồng duyệt'}
        </button>
        <Link href="/approvals/workflows" className={buttonClass('secondary')}>
          Hủy
        </Link>
      </div>
    </div>
  );
}
