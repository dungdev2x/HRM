'use client';

import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type IsValidConnection,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '@/components/processes/flow/process-flow.css';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState, type DragEvent } from 'react';
import { FlowDisplayContext, flowToGraph, graphToFlow, NodeIcon, processNodeTypes, edgeVisual, targetHandleFor, type FlowDisplay, type FlowEdge, type FlowNode } from '@/components/processes/flow/ProcessFlowNodes';
import { useFeedback } from '@/components/feedback/ConfirmProvider';
import { buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SelectField } from '@/components/ui/SelectField';
import { apiRequest } from '@/lib/client-api';
import {
  autoLayoutGraph,
  DEFAULT_STEP_CONFIG,
  NODE_WIDTH,
  PROCESS_EDGE_BRANCH_LABELS,
  PROCESS_END_OUTCOME_LABELS,
  PROCESS_END_OUTCOMES,
  PROCESS_NODE_TYPE_LABELS,
  processGraphSummary,
  stepConfig,
  validateProcessGraph,
  type ProcessEdgeBranch,
  type ProcessEndOutcome,
  type ProcessGraph,
  type ProcessNodeData,
  type ProcessNodeType,
} from '@/lib/process-graph';
import type { SelectOption } from '@/types';
import {
  PROCESS_ASSIGNEE_TYPE_HINTS,
  PROCESS_ASSIGNEE_TYPE_LABELS,
  PROCESS_ASSIGNEE_TYPES,
  PROCESS_CATEGORIES,
  PROCESS_CATEGORY_COLORS,
  PROCESS_CATEGORY_LABELS,
  type ProcessAssigneeType,
  type ProcessCategory,
} from '@/types/process';

export interface DesignerMeta {
  code: string;
  name: string;
  category: ProcessCategory;
  description: string;
  color: string;
  is_active: boolean;
}

interface Props {
  templateId?: number;
  initialMeta: DesignerMeta;
  initialGraph: ProcessGraph;
  roles: SelectOption[];
  users: SelectOption[];
}

const DND_TYPE = 'application/x-process-node';
const CATEGORY_OPTIONS: SelectOption[] = PROCESS_CATEGORIES.map((c) => ({ value: c, label: PROCESS_CATEGORY_LABELS[c] }));
const ASSIGNEE_OPTIONS: SelectOption[] = PROCESS_ASSIGNEE_TYPES.map((t) => ({ value: t, label: PROCESS_ASSIGNEE_TYPE_LABELS[t] }));
const OUTCOME_OPTIONS: SelectOption[] = PROCESS_END_OUTCOMES.map((o) => ({ value: o, label: PROCESS_END_OUTCOME_LABELS[o] }));

const PALETTE: { type: ProcessNodeType; hint: string; cls: string }[] = [
  { type: 'task', hint: 'Người phụ trách đánh dấu hoàn thành', cls: 'bg-brand-100 text-brand-700' },
  { type: 'approval', hint: 'Duyệt hoặc từ chối (có thể quay lại bước trước)', cls: 'bg-violet-50 text-violet-700' },
  { type: 'end', hint: 'Kết thúc quy trình: hoàn thành hoặc từ chối', cls: 'bg-slate-100 text-slate-600' },
  { type: 'start', hint: 'Điểm bắt đầu (mỗi quy trình 1 nút)', cls: 'bg-emerald-100 text-emerald-700' },
];

let seq = 0;
const newId = (type: ProcessNodeType) => `${type === 'approval' ? 'a' : type === 'task' ? 't' : type === 'end' ? 'end' : 'start'}_${Date.now().toString(36)}${++seq}`;

function newNodeData(type: ProcessNodeType): ProcessNodeData {
  if (type === 'task' || type === 'approval') return { name: '', ...DEFAULT_STEP_CONFIG, assignee_type: type === 'approval' ? 'subject_manager' : 'role' };
  if (type === 'end') return { name: 'Hoàn thành', outcome: 'completed' };
  return { name: 'Bắt đầu' };
}

/* ------------------------------------------------------------------ */
/* Trinh thiet ke                                                      */
/* ------------------------------------------------------------------ */

export function ProcessDesigner(props: Props) {
  return (
    <ReactFlowProvider>
      <DesignerInner {...props} />
    </ReactFlowProvider>
  );
}

function DesignerInner({ templateId, initialMeta, initialGraph, roles, users }: Props) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const rf = useReactFlow<FlowNode, FlowEdge>();
  const wrapRef = useRef<HTMLDivElement>(null);
  const initial = useMemo(() => graphToFlow(initialGraph), [initialGraph]);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges);
  const [meta, setMeta] = useState<DesignerMeta>(initialMeta);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [showIssues, setShowIssues] = useState(false);

  const graph = useMemo(() => flowToGraph(nodes, edges), [nodes, edges]);
  const issues = useMemo(() => validateProcessGraph(graph), [graph]);
  const summary = useMemo(() => processGraphSummary(graph), [graph]);
  const issuesByNode = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const i of issues) if (i.nodeId) (m[i.nodeId] ??= []).push(i.message);
    return m;
  }, [issues]);

  const roleLabel = useCallback((code: string | null | undefined) => (code ? (roles.find((r) => String(r.value) === code)?.label ?? code) : ''), [roles]);
  const userLabel = useCallback(
    (id: number | null | undefined) => (id ? (users.find((u) => Number(u.value) === Number(id))?.label.replace(/\s*\(.*\)$/, '') ?? '') : ''),
    [users],
  );
  const connected = useMemo(() => new Set(edges.map((e) => `${e.source}:${e.data?.branch ?? e.sourceHandle}`)), [edges]);
  // Canh tu choi quay lui vao cong ben phai cua nut dich (tinh lai theo vi tri hien tai)
  const displayEdges = useMemo(() => {
    const pos = new Map(nodes.map((n) => [n.id, n.position]));
    return edges.map((e) => {
      const th = targetHandleFor((e.data?.branch ?? 'next') as ProcessEdgeBranch, pos.get(e.source), pos.get(e.target));
      return e.targetHandle === th ? e : { ...e, targetHandle: th };
    });
  }, [nodes, edges]);
  const display = useMemo<FlowDisplay>(
    () => ({
      connected,
      // Loi chi hien sau khi nguoi dung bam Kiem tra / Luu de khong lam roi mat khi dang ve
      issues: showIssues ? issuesByNode : {},
      subtitle: (n) => {
        if (n.type !== 'task' && n.type !== 'approval') return '';
        const c = stepConfig({ id: n.id, type: n.type, x: 0, y: 0, data: n.data });
        const who =
          c.assignee_type === 'role'
            ? roleLabel(c.assignee_role) || 'Chưa chọn vai trò'
            : c.assignee_type === 'user'
              ? userLabel(c.assignee_user_id) || 'Chưa chọn người'
              : PROCESS_ASSIGNEE_TYPE_LABELS[c.assignee_type];
        return `${who} · ${c.duration_days} ngày`;
      },
    }),
    [issuesByNode, roleLabel, userLabel, showIssues, connected],
  );

  const selectedNode = nodes.find((n) => n.selected);
  const selectedEdge = selectedNode ? undefined : edges.find((e) => e.selected);

  /* ---------------- Noi canh ---------------- */

  const isValidConnection: IsValidConnection<FlowEdge> = useCallback(
    (c) => {
      if (!c.source || !c.target || c.source === c.target) return false;
      const target = rf.getNode(c.target);
      return !!target && target.type !== 'start';
    },
    [rf],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      const branch = (c.sourceHandle ?? 'next') as ProcessEdgeBranch;
      setEdges((list) => {
        // Moi nhanh chi 1 canh: noi lai se thay canh cu
        const kept = list.filter((e) => !(e.source === c.source && (e.data?.branch ?? e.sourceHandle) === branch));
        const edge: FlowEdge = {
          id: `e_${c.source}_${branch}_${Date.now().toString(36)}`,
          source: c.source,
          target: c.target,
          sourceHandle: branch,
          targetHandle: 'in',
          data: { branch },
          ...edgeVisual(branch),
        };
        return addEdge(edge, kept);
      });
    },
    [setEdges],
  );

  /* ---------------- Them nut ---------------- */

  const addNode = useCallback(
    (type: ProcessNodeType, center?: { x: number; y: number }) => {
      if (type === 'start' && nodes.some((n) => n.type === 'start')) {
        toast('Quy trình chỉ có 1 nút bắt đầu', 'error');
        return;
      }
      let pos = center;
      if (!pos) {
        // Them bang nut bam: dat ben phai nut dang chon, hoac duoi nut thap nhat (khong de len nut khac)
        const sel = nodes.find((n) => n.selected);
        if (sel) pos = { x: sel.position.x + NODE_WIDTH[sel.type as ProcessNodeType] / 2 + 310, y: sel.position.y + 30 };
        else if (nodes.length) {
          const bottom = Math.max(...nodes.map((n) => n.position.y + (n.measured?.height ?? 60)));
          const right = Math.max(...nodes.map((n) => n.position.x + NODE_WIDTH[n.type as ProcessNodeType]));
          pos = { x: right + 180, y: bottom - 30 };
        } else {
          const r = wrapRef.current?.getBoundingClientRect();
          pos = r ? rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 };
        }
        const target = pos;
        requestAnimationFrame(() => void rf.setCenter(target.x, target.y, { zoom: rf.getZoom(), duration: 250 }));
      }
      const id = newId(type);
      const node: FlowNode = {
        id,
        type,
        position: { x: Math.round(pos.x - NODE_WIDTH[type] / 2), y: Math.round(pos.y - 30) },
        data: newNodeData(type) as FlowNode['data'],
        deletable: type !== 'start',
        selected: true,
      };
      setNodes((list) => [...list.map((n) => ({ ...n, selected: false })), node]);
      setEdges((list) => list.map((e) => ({ ...e, selected: false })));
    },
    [nodes, rf, setNodes, setEdges, toast],
  );

  const onDragOver = (e: DragEvent) => {
    if (e.dataTransfer.types.includes(DND_TYPE)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    }
  };
  const onDrop = (e: DragEvent) => {
    const type = e.dataTransfer.getData(DND_TYPE) as ProcessNodeType;
    if (!type) return;
    e.preventDefault();
    addNode(type, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
  };

  /* ---------------- Sua / xoa ---------------- */

  const updateNodeData = (id: string, patch: Partial<ProcessNodeData>) =>
    setNodes((list) => list.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)));

  async function removeNode(id: string) {
    const n = nodes.find((x) => x.id === id);
    if (!n || n.type === 'start') return;
    if (n.data.name?.trim() && (n.type === 'task' || n.type === 'approval')) {
      const ok = await confirm({ title: 'Xóa bước', description: `Bước “${n.data.name}” và các liên kết của bước sẽ bị xóa khỏi sơ đồ.`, confirmLabel: 'Xóa', tone: 'danger' });
      if (!ok) return;
    }
    setNodes((list) => list.filter((x) => x.id !== id));
    setEdges((list) => list.filter((e) => e.source !== id && e.target !== id));
  }
  const removeEdge = (id: string) => setEdges((list) => list.filter((e) => e.id !== id));

  /* ---------------- Bo cuc / tap trung ---------------- */

  function layout() {
    const laid = autoLayoutGraph(graph);
    const pos = new Map(laid.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
    setNodes((list) => list.map((n) => ({ ...n, position: pos.get(n.id) ?? n.position })));
    requestAnimationFrame(() => void rf.fitView({ padding: 0.15, duration: 300, maxZoom: 1 }));
  }

  function focusNode(id: string) {
    const n = rf.getNode(id);
    if (!n) return;
    setNodes((list) => list.map((x) => ({ ...x, selected: x.id === id })));
    setEdges((list) => list.map((e) => ({ ...e, selected: false })));
    void rf.setCenter(n.position.x + NODE_WIDTH[n.type as ProcessNodeType] / 2, n.position.y + 40, { zoom: 1, duration: 300 });
  }

  /* ---------------- Luu ---------------- */

  async function save() {
    setShowIssues(true);
    if (issues.length) {
      toast(`Sơ đồ còn ${issues.length} lỗi, vui lòng kiểm tra lại`, 'error');
      const first = issues.find((i) => i.nodeId);
      if (first?.nodeId) focusNode(first.nodeId);
      return;
    }
    setSaving(true);
    setErrors({});
    const payload = { ...meta, description: meta.description || null, color: meta.color || null, graph };
    const res = await apiRequest<{ id: number }>(templateId ? `/api/processes/templates/${templateId}` : '/api/processes/templates', templateId ? 'PUT' : 'POST', payload);
    setSaving(false);
    if (!res.success) {
      setErrors(res.details ?? {});
      toast(res.details?.graph?.[0] ?? res.error, 'error');
      return;
    }
    toast(res.message ?? 'Đã lưu', 'success');
    router.push('/processes/templates');
    router.refresh();
  }

  const setMetaField = <K extends keyof DesignerMeta>(k: K, v: DesignerMeta[K]) => setMeta((m) => ({ ...m, [k]: v }));
  const color = meta.color || PROCESS_CATEGORY_COLORS[meta.category];
  const fieldError = (name: string) => (errors[name]?.length ? <p className="mt-1 text-xs text-red-600">{errors[name][0]}</p> : null);

  return (
    <div className="space-y-6">
      <Card title="Thông tin chung">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label className="label" htmlFor="pt-name">
              Tên quy trình <span className="text-red-500">*</span>
            </label>
            <input id="pt-name" className="input" value={meta.name} onChange={(e) => setMetaField('name', e.target.value)} placeholder="VD: Tiếp nhận nhân viên mới" />
            {fieldError('name')}
          </div>
          <div>
            <label className="label" htmlFor="pt-code">
              Mã quy trình <span className="text-red-500">*</span>
            </label>
            <input id="pt-code" className="input uppercase" value={meta.code} onChange={(e) => setMetaField('code', e.target.value)} placeholder="VD: QT_ONBOARD" />
            {fieldError('code')}
          </div>
          <div>
            <label className="label">Nhóm</label>
            <SelectField options={CATEGORY_OPTIONS} value={meta.category} onChange={(v) => setMetaField('category', (v || 'other') as ProcessCategory)} clearable={false} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="label" htmlFor="pt-desc">
              Mô tả
            </label>
            <input id="pt-desc" className="input" value={meta.description} onChange={(e) => setMetaField('description', e.target.value)} placeholder="Mục đích, phạm vi áp dụng của quy trình" />
          </div>
          <div>
            <label className="label" htmlFor="pt-color">
              Màu nhận diện
            </label>
            <div className="flex h-[38px] items-center gap-2">
              <input
                id="pt-color"
                type="color"
                className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                value={color}
                onChange={(e) => setMetaField('color', e.target.value)}
              />
              <span className="text-xs text-slate-500">{meta.color ? meta.color : 'Theo nhóm'}</span>
              {meta.color && (
                <button type="button" className="text-xs text-brand-700 hover:underline" onClick={() => setMetaField('color', '')}>
                  Dùng màu nhóm
                </button>
              )}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2 lg:col-span-4">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={meta.is_active} onChange={(e) => setMetaField('is_active', e.target.checked)} />
            Đang sử dụng (cho phép khởi tạo phiếu mới)
          </label>
        </div>
      </Card>

      <div className="card overflow-hidden">
        {/* Thanh cong cu */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5">
          <h2 className="mr-2 text-base font-semibold text-slate-800">Sơ đồ quy trình</h2>
          <span className="text-xs text-slate-500">
            {summary.step_count} bước · đường chính {summary.main_steps} bước, khoảng {summary.main_days} ngày
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button type="button" className={buttonClass('secondary', 'sm')} onClick={layout}>
              Tự sắp xếp
            </button>
            <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => void rf.fitView({ padding: 0.15, duration: 300, maxZoom: 1 })}>
              Vừa khung
            </button>
            <button
              type="button"
              onClick={() => setShowIssues((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium ${
                issues.length ? 'bg-red-50 text-red-700 hover:bg-red-100' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {issues.length ? `${issues.length} lỗi cần sửa` : '✓ Sơ đồ hợp lệ'}
            </button>
            <button type="button" className={buttonClass('primary', 'sm')} onClick={() => void save()} disabled={saving}>
              {saving ? 'Đang lưu...' : templateId ? 'Lưu thay đổi' : 'Tạo quy trình'}
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row">
          {/* Bang cong cu: keo tha hoac bam de them */}
          <aside className="border-b border-slate-200 p-3 lg:w-52 lg:shrink-0 lg:border-r lg:border-b-0">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">Kéo thả vào sơ đồ</p>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {PALETTE.filter((p) => p.type !== 'start' || !nodes.some((n) => n.type === 'start')).map((p) => (
                <button
                  key={p.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DND_TYPE, p.type);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={() => addNode(p.type)}
                  title={`${p.hint}. Kéo vào sơ đồ hoặc bấm để thêm.`}
                  className="flex cursor-grab items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left text-sm font-medium text-slate-700 shadow-xs transition hover:border-brand-300 hover:shadow-sm active:cursor-grabbing"
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${p.cls}`}>
                    <NodeIcon type={p.type} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">{PROCESS_NODE_TYPE_LABELS[p.type]}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 hidden space-y-1.5 text-xs leading-5 text-slate-500 lg:block">
              <p>• Kéo từ chấm tròn dưới nút sang nút khác để nối.</p>
              <p>
                • Nút phê duyệt có nhánh <span className="font-semibold text-emerald-600">Duyệt</span> (dưới) và{' '}
                <span className="font-semibold text-red-500">Từ chối</span> (phải); nhánh từ chối có thể quay lại bước trước để làm lại.
              </p>
              <p>• Chọn nút / liên kết rồi nhấn Delete để xóa.</p>
            </div>
          </aside>

          {/* Khung ve */}
          <div ref={wrapRef} className="relative h-[680px] min-w-0 flex-1" onDragOver={onDragOver} onDrop={onDrop}>
            <FlowDisplayContext.Provider value={display}>
              <ReactFlow<FlowNode, FlowEdge>
                className="process-flow"
                nodes={nodes}
                edges={displayEdges}
                nodeTypes={processNodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                isValidConnection={isValidConnection}
                deleteKeyCode={['Backspace', 'Delete']}
                fitView
                fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
                minZoom={0.25}
                maxZoom={1.6}
                snapToGrid
                snapGrid={[10, 10]}
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} />
                <Controls showInteractive={false} />
                <MiniMap pannable zoomable nodeColor={(n) => (n.type === 'approval' ? '#a78bfa' : n.type === 'task' ? color : n.type === 'end' ? '#94a3b8' : '#34d399')} />
                {showIssues && issues.length > 0 && (
                  <Panel position="top-left">
                    <div className="max-h-72 w-80 overflow-auto rounded-xl border border-red-200 bg-white p-2 shadow-lg">
                      <p className="px-1 pb-1 text-xs font-semibold text-red-700">Cần sửa trước khi lưu</p>
                      <ul className="space-y-0.5">
                        {issues.map((i, k) => (
                          <li key={k}>
                            <button
                              type="button"
                              disabled={!i.nodeId}
                              onClick={() => i.nodeId && focusNode(i.nodeId)}
                              className="w-full rounded-md px-1.5 py-1 text-left text-xs text-slate-700 enabled:hover:bg-red-50"
                            >
                              <span className="mr-1 text-red-500">•</span>
                              {i.message}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Panel>
                )}
              </ReactFlow>
            </FlowDisplayContext.Provider>
          </div>

          {/* Bang thuoc tinh */}
          <aside className="border-t border-slate-200 p-4 lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l" style={{ maxHeight: 680 }}>
            {selectedNode ? (
              <NodeInspector
                key={selectedNode.id}
                node={selectedNode}
                errors={issuesByNode[selectedNode.id] ?? []}
                roles={roles}
                users={users}
                onChange={(patch) => updateNodeData(selectedNode.id, patch)}
                onDelete={() => void removeNode(selectedNode.id)}
                outgoing={edges.filter((e) => e.source === selectedNode.id)}
                nameOf={(id) => nodes.find((n) => n.id === id)?.data.name || PROCESS_NODE_TYPE_LABELS[(nodes.find((n) => n.id === id)?.type ?? 'task') as ProcessNodeType]}
              />
            ) : selectedEdge ? (
              <EdgeInspector
                edge={selectedEdge}
                sourceName={nodes.find((n) => n.id === selectedEdge.source)?.data.name || 'Bắt đầu'}
                targetName={nodes.find((n) => n.id === selectedEdge.target)?.data.name || '—'}
                onDelete={() => removeEdge(selectedEdge.id)}
              />
            ) : (
              <div className="text-sm text-slate-500">
                <p className="font-medium text-slate-700">Chưa chọn nút nào</p>
                <p className="mt-1">Bấm vào một nút hoặc liên kết trên sơ đồ để chỉnh sửa thuộc tính.</p>
                <dl className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                  <div className="flex justify-between">
                    <dt>Số bước</dt>
                    <dd className="font-semibold text-slate-700">{summary.step_count}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Đường chính</dt>
                    <dd className="font-semibold text-slate-700">
                      {summary.main_steps} bước · {summary.main_days} ngày
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Nhánh từ chối</dt>
                    <dd className="font-semibold text-slate-700">{edges.filter((e) => e.data?.branch === 'rejected').length}</dd>
                  </div>
                </dl>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bang thuoc tinh                                                     */
/* ------------------------------------------------------------------ */

function InspectorHeader({ type, title, onDelete }: { type: ProcessNodeType; title: string; onDelete?: () => void }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
        <NodeIcon type={type} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{title}</p>
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} className="rounded-lg px-2 py-1 text-sm font-medium text-red-600 hover:bg-red-50">
          Xóa
        </button>
      )}
    </div>
  );
}

function NodeInspector({
  node,
  errors,
  roles,
  users,
  onChange,
  onDelete,
  outgoing,
  nameOf,
}: {
  node: FlowNode;
  errors: string[];
  roles: SelectOption[];
  users: SelectOption[];
  onChange: (patch: Partial<ProcessNodeData>) => void;
  onDelete: () => void;
  outgoing: FlowEdge[];
  nameOf: (id: string) => string;
}) {
  const type = node.type as ProcessNodeType;
  const d = node.data;
  const isStep = type === 'task' || type === 'approval';
  const branchTarget = (b: ProcessEdgeBranch) => {
    const e = outgoing.find((x) => (x.data?.branch ?? x.sourceHandle) === b);
    return e ? nameOf(e.target) : null;
  };

  return (
    <div>
      <InspectorHeader type={type} title={PROCESS_NODE_TYPE_LABELS[type]} onDelete={type === 'start' ? undefined : onDelete} />
      {errors.length > 0 && (
        <ul className="mb-4 space-y-1 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      {type === 'start' && <p className="text-sm text-slate-500">Điểm bắt đầu khi khởi tạo phiếu. Nối nút này tới bước đầu tiên.</p>}
      {type === 'end' && (
        <div className="space-y-4">
          <div>
            <label className="label">Tên kết thúc</label>
            <input className="input" value={d.name ?? ''} onChange={(e) => onChange({ name: e.target.value })} placeholder="VD: Hoàn thành, Không mua" />
          </div>
          <div>
            <label className="label">Kết quả của phiếu</label>
            <SelectField options={OUTCOME_OPTIONS} value={d.outcome ?? 'completed'} onChange={(v) => onChange({ outcome: (v || 'completed') as ProcessEndOutcome })} clearable={false} />
            <p className="mt-1 text-xs text-slate-500">Phiếu đi tới nút này sẽ được đánh dấu {(d.outcome ?? 'completed') === 'rejected' ? '“Bị từ chối”' : '“Hoàn thành”'}.</p>
          </div>
        </div>
      )}
      {isStep && (
        <div className="space-y-4">
          <div>
            <label className="label">
              Tên bước <span className="text-red-500">*</span>
            </label>
            <input className="input" autoFocus={!d.name} value={d.name ?? ''} onChange={(e) => onChange({ name: e.target.value })} placeholder="VD: Cấp tài khoản và thiết bị" />
          </div>
          <div>
            <label className="label">Người phụ trách</label>
            <SelectField
              options={ASSIGNEE_OPTIONS}
              value={d.assignee_type ?? 'role'}
              onChange={(v) => onChange({ assignee_type: (v || 'role') as ProcessAssigneeType })}
              clearable={false}
            />
            <p className="mt-1 text-xs text-slate-500">{PROCESS_ASSIGNEE_TYPE_HINTS[d.assignee_type ?? 'role']}</p>
          </div>
          {(d.assignee_type ?? 'role') === 'role' && (
            <div>
              <label className="label">
                Vai trò <span className="text-red-500">*</span>
              </label>
              <SelectField options={roles} value={d.assignee_role ?? ''} onChange={(v) => onChange({ assignee_role: v || null })} placeholder="Chọn vai trò" />
            </div>
          )}
          {d.assignee_type === 'user' && (
            <div>
              <label className="label">
                Người dùng <span className="text-red-500">*</span>
              </label>
              <SelectField
                options={users}
                value={d.assignee_user_id ? String(d.assignee_user_id) : ''}
                onChange={(v) => onChange({ assignee_user_id: v ? Number(v) : null })}
                placeholder="Chọn người dùng"
              />
            </div>
          )}
          <div>
            <label className="label">Thời hạn xử lý (ngày)</label>
            <input
              type="number"
              min={0}
              max={365}
              className="input"
              value={d.duration_days ?? ''}
              onChange={(e) => onChange({ duration_days: e.target.value === '' ? 0 : Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Mô tả / hướng dẫn</label>
            <textarea className="input" rows={2} value={d.description ?? ''} onChange={(e) => onChange({ description: e.target.value || null })} placeholder="Việc cần làm ở bước này" />
          </div>
          <div>
            <label className="label">Danh sách kiểm tra</label>
            <textarea
              className="input"
              rows={3}
              value={d.checklist ?? ''}
              onChange={(e) => onChange({ checklist: e.target.value || null })}
              placeholder={'Mỗi dòng một mục, VD:\nTạo email công ty\nCấp laptop'}
            />
          </div>
          {type === 'task' ? (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={d.is_required !== false} onChange={(e) => onChange({ is_required: e.target.checked })} />
              Bắt buộc (bỏ chọn để cho phép bỏ qua)
            </label>
          ) : (
            <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs">
              <p>
                <span className="font-semibold text-emerald-600">Duyệt →</span> {branchTarget('approved') ?? <span className="text-red-600">chưa nối</span>}
              </p>
              <p>
                <span className="font-semibold text-red-500">Từ chối →</span> {branchTarget('rejected') ?? <span className="text-slate-500">kết thúc phiếu (bị từ chối)</span>}
              </p>
              <p className="text-slate-500">Kéo chấm đỏ bên phải tới một bước trước đó để yêu cầu làm lại khi bị từ chối.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EdgeInspector({ edge, sourceName, targetName, onDelete }: { edge: FlowEdge; sourceName: string; targetName: string; onDelete: () => void }) {
  const branch = (edge.data?.branch ?? 'next') as ProcessEdgeBranch;
  const tone = branch === 'approved' ? 'text-emerald-600' : branch === 'rejected' ? 'text-red-500' : 'text-slate-600';
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Liên kết</p>
        <button type="button" onClick={onDelete} className="rounded-lg px-2 py-1 text-sm font-medium text-red-600 hover:bg-red-50">
          Xóa
        </button>
      </div>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Từ</dt>
          <dd className="font-medium text-slate-800">{sourceName}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Nhánh</dt>
          <dd className={`font-semibold ${tone}`}>{PROCESS_EDGE_BRANCH_LABELS[branch]}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Đến</dt>
          <dd className="font-medium text-slate-800">{targetName}</dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-slate-500">Để đổi đích, kéo lại từ chấm tròn của nút nguồn sang nút mới (liên kết cũ được thay thế).</p>
    </div>
  );
}
