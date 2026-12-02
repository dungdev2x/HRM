'use client';

import type { ReactNode } from 'react';
import { SelectField } from '@/components/ui/SelectField';
import {
  APPROVAL_MODE_LABELS,
  APPROVAL_MODES,
  BRANCH_LABELS,
  describeCondition,
  ESCALATION_ACTION_LABELS,
  ESCALATION_ACTIONS,
  NODE_TYPE_LABELS,
  type ApprovalNodeData,
  type BranchLabel,
  type ConditionFieldDef,
  type GraphIssue,
  type OptionCatalog,
  type WorkflowEdge,
  type WorkflowGraph,
  type WorkflowNode,
} from '@/lib/approval-graph';
import type { SelectOption } from '@/types';
import { APPROVER_TYPE_LABELS, APPROVER_TYPES, type ApproverType } from '@/types/approval';
import { ConditionRulesEditor } from './ConditionRulesEditor';

export interface InspectorLookups {
  roles: SelectOption[];
  users: SelectOption[];
  positions: SelectOption[];
  fields: ConditionFieldDef[];
  catalog: OptionCatalog;
}

const APPROVER_OPTIONS = APPROVER_TYPES.map((t) => ({ value: t, label: APPROVER_TYPE_LABELS[t] }));
const MODE_OPTIONS = APPROVAL_MODES.map((m) => ({ value: m, label: APPROVAL_MODE_LABELS[m] }));
const ESCALATION_OPTIONS = ESCALATION_ACTIONS.map((a) => ({ value: a, label: ESCALATION_ACTION_LABELS[a] }));

const APPROVER_HELP: Record<ApproverType, string> = {
  direct_manager: 'Quản lý trực tiếp của người gửi; nếu không có thì trưởng phòng ban.',
  department_head: 'Trưởng phòng ban của người gửi; nếu chính là người gửi thì lên phòng ban cấp trên.',
  role: 'Mọi người dùng thuộc vai trò này.',
  position: 'Mọi nhân viên đang giữ chức vụ này (có tài khoản đang hoạt động).',
  specific_user: 'Chỉ người dùng được chọn.',
};

const ESCALATION_HELP: Record<string, string> = {
  none: 'Không làm gì khi quá hạn.',
  notify: 'Gửi nhắc nhở cho người duyệt (và người được ủy quyền), báo người gửi đơn.',
  escalate_manager: 'Thêm quản lý trực tiếp của người duyệt chưa xử lý vào bước này; cấp trên duyệt là bước hoàn tất.',
  auto_approve: 'Hệ thống tự duyệt bước và chuyển bước tiếp theo (ghi rõ trong tiến trình duyệt).',
};

function Field({ label, children, help, htmlFor }: { label: string; children: ReactNode; help?: string; htmlFor?: string }) {
  return (
    <div>
      <label className="label text-xs" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {help && <p className="mt-1 text-[11px] leading-snug text-slate-400">{help}</p>}
    </div>
  );
}

function nodeOptions(graph: WorkflowGraph, exceptId: string): SelectOption[] {
  return graph.nodes
    .filter((n) => n.id !== exceptId && n.type !== 'start')
    .map((n) => ({ value: n.id, label: `${NODE_TYPE_LABELS[n.type]}: ${n.data.name}` }));
}

export interface NodeInspectorProps extends InspectorLookups {
  graph: WorkflowGraph;
  node: WorkflowNode;
  issues: GraphIssue[];
  onChangeNode: (node: WorkflowNode) => void;
  /** Noi nut toi dich (branch cho nut dieu kien); target '' = bo noi */
  onConnect: (sourceId: string, targetId: string, branch: BranchLabel | null) => void;
  onDelete: () => void;
}

/** Bang thuoc tinh cua nut dang chon */
export function NodeInspector({ graph, node, issues, onChangeNode, onConnect, onDelete, roles, users, positions, fields, catalog }: NodeInspectorProps) {
  const targetOf = (branch: BranchLabel | null): string =>
    graph.edges.find((e) => e.source === node.id && (node.type !== 'condition' || e.branch === branch))?.target ?? '';
  const targets = nodeOptions(graph, node.id);

  const setApproval = (patch: Partial<ApprovalNodeData>): void => {
    if (node.type !== 'approval') return;
    onChangeNode({ ...node, data: { ...node.data, ...patch } });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-800">{NODE_TYPE_LABELS[node.type]}</h3>
        {node.type !== 'start' && (
          <button type="button" onClick={onDelete} className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50">
            Xóa nút
          </button>
        )}
      </div>

      {issues.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
          {issues.map((i, idx) => (
            <li key={idx}>• {i.message}</li>
          ))}
        </ul>
      )}

      <Field label="Tên hiển thị" htmlFor="node-name">
        <input
          id="node-name"
          className="input py-1.5 text-sm"
          value={node.data.name}
          maxLength={150}
          onChange={(e) => onChangeNode({ ...node, data: { ...node.data, name: e.target.value } } as WorkflowNode)}
        />
      </Field>

      {node.type === 'approval' && (
        <>
          <Field label="Người duyệt" help={APPROVER_HELP[node.data.approver_type]}>
            <SelectField
              size="sm"
              options={APPROVER_OPTIONS}
              value={node.data.approver_type}
              clearable={false}
              searchable={false}
              onChange={(v) => setApproval({ approver_type: v as ApproverType })}
            />
          </Field>
          {node.data.approver_type === 'role' && (
            <Field label="Vai trò duyệt">
              <SelectField size="sm" options={roles} value={node.data.role_code ?? ''} onChange={(v) => setApproval({ role_code: v || null })} placeholder="Chọn vai trò" />
            </Field>
          )}
          {node.data.approver_type === 'position' && (
            <Field label="Chức vụ duyệt">
              <SelectField
                size="sm"
                options={positions}
                value={node.data.position_id ? String(node.data.position_id) : ''}
                onChange={(v) => setApproval({ position_id: v ? Number(v) : null })}
                placeholder="Chọn chức vụ"
              />
            </Field>
          )}
          {node.data.approver_type === 'specific_user' && (
            <Field label="Người dùng">
              <SelectField
                size="sm"
                options={users}
                value={node.data.user_id ? String(node.data.user_id) : ''}
                onChange={(v) => setApproval({ user_id: v ? Number(v) : null })}
                placeholder="Chọn người duyệt"
              />
            </Field>
          )}
          <Field label="Khi có nhiều người duyệt">
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-0.5" role="radiogroup" aria-label="Chế độ duyệt">
              {MODE_OPTIONS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={node.data.approval_mode === m.value}
                  onClick={() => setApproval({ approval_mode: m.value })}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium ${node.data.approval_mode === m.value ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </Field>
          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={node.data.allow_self_skip} onChange={(e) => setApproval({ allow_self_skip: e.target.checked })} />
            <span>
              Tự bỏ qua nếu không xác định được người duyệt
              <span className="block text-[11px] text-slate-400">Bỏ chọn: đơn được chuyển cho Phòng Nhân sự duyệt thay.</span>
            </span>
          </label>

          <div className="space-y-3 rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-700">Thời hạn xử lý (SLA)</p>
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <div className="relative">
                <input
                  className="input py-1.5 pr-9 text-sm"
                  type="number"
                  min={1}
                  max={2000}
                  aria-label="Số giờ xử lý tối đa"
                  placeholder="Không"
                  value={node.data.sla_hours ?? ''}
                  onChange={(e) => {
                    const h = e.target.value === '' ? null : Math.max(1, Math.min(2000, Math.round(Number(e.target.value))));
                    setApproval({ sla_hours: h, ...(h === null ? { escalation_action: 'none' as const } : {}) });
                  }}
                />
                <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-slate-400">giờ</span>
              </div>
              <SelectField
                size="sm"
                options={ESCALATION_OPTIONS}
                value={node.data.escalation_action}
                clearable={false}
                searchable={false}
                disabled={!node.data.sla_hours}
                onChange={(v) => setApproval({ escalation_action: v as ApprovalNodeData['escalation_action'] })}
              />
            </div>
            <p className="text-[11px] leading-snug text-slate-400">
              {node.data.sla_hours ? ESCALATION_HELP[node.data.escalation_action] : 'Nhập số giờ để chọn cách xử lý khi bước quá hạn.'}
            </p>
          </div>
        </>
      )}

      {node.type === 'condition' && (
        <>
          <ConditionRulesEditor data={node.data} fields={fields} catalog={catalog} onChange={(data) => onChangeNode({ ...node, data })} />
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <span className="font-semibold">Diễn giải: </span>
            {describeCondition(node.data, (k) => fields.find((f) => f.key === k), catalog)}
          </p>
        </>
      )}

      {node.type !== 'end' && (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-700">Nối tới</p>
          {(node.type === 'condition' ? (['yes', 'no'] as const) : [null]).map((branch) => (
            <Field key={branch ?? 'next'} label={branch ? `Nhánh “${BRANCH_LABELS[branch]}”` : 'Bước tiếp theo'}>
              <SelectField size="sm" options={targets} value={targetOf(branch)} onChange={(v) => onConnect(node.id, v, branch)} placeholder="Chưa nối" />
            </Field>
          ))}
          <p className="text-[11px] text-slate-400">Hoặc kéo từ chấm tròn ở đáy nút tới nút đích trên sơ đồ.</p>
        </div>
      )}
    </div>
  );
}

/** Bang thuoc tinh cua duong noi dang chon */
export function EdgeInspector({
  graph,
  edge,
  onChange,
  onDelete,
}: {
  graph: WorkflowGraph;
  edge: WorkflowEdge;
  onChange: (edge: WorkflowEdge) => void;
  onDelete: () => void;
}) {
  const source = graph.nodes.find((n) => n.id === edge.source);
  const target = graph.nodes.find((n) => n.id === edge.target);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-800">Đường nối</h3>
        <button type="button" onClick={onDelete} className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50">
          Xóa đường nối
        </button>
      </div>
      <p className="text-sm text-slate-600">
        <span className="font-medium">{source?.data.name ?? '?'}</span> → <span className="font-medium">{target?.data.name ?? '?'}</span>
      </p>
      {source?.type === 'condition' && (
        <Field label="Nhánh">
          <SelectField
            size="sm"
            options={[
              { value: 'yes', label: 'Có (điều kiện đúng)' },
              { value: 'no', label: 'Không (điều kiện sai)' },
            ]}
            value={edge.branch ?? ''}
            clearable={false}
            searchable={false}
            onChange={(v) => onChange({ ...edge, branch: v as BranchLabel })}
          />
        </Field>
      )}
    </div>
  );
}
