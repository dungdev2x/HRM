import Link from 'next/link';
import { CategoryBadge, DueText, ProcessStatusBadge, StepStatusBadge, processColor } from '@/components/processes/ProcessBits';
import { PersonAvatar } from '@/components/tasks/TaskBits';
import { ActionButton } from '@/components/ui/ActionButton';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { ProcessGraphView } from '@/components/processes/flow/ProcessGraphView';
import { isStepNode, nextNodeId, stepConfig, type ProcessGraph } from '@/lib/process-graph';
import { activeUserOptions, roleCodeOptions } from '@/services/approval-workflow.service';
import { getProcessInstanceDetail } from '@/services/process.service';
import {
  PROCESS_ASSIGNEE_TYPE_LABELS,
  PROCESS_STEP_TYPE_LABELS,
  processProgress,
  type ProcessInstanceStepWithNames,
  type ProcessStepStatus,
} from '@/types/process';

export const metadata = { title: 'Phiếu quy trình' };

/** Mau + ky hieu cua nut tron tren dong thoi gian */
const DOT: Record<ProcessStepStatus, { cls: string; mark: string }> = {
  pending: { cls: 'bg-white text-slate-400 ring-slate-300', mark: '' },
  in_progress: { cls: 'bg-brand-500 text-white ring-brand-200', mark: '' },
  done: { cls: 'bg-emerald-500 text-white ring-emerald-200', mark: '✓' },
  skipped: { cls: 'bg-amber-400 text-white ring-amber-200', mark: '↷' },
  rejected: { cls: 'bg-red-500 text-white ring-red-200', mark: '✕' },
};

function assigneeLine(s: ProcessInstanceStepWithNames): string {
  if (s.assignee_type === 'role') return `${s.role_name ?? s.assignee_role ?? 'Vai trò'}${s.assignee_name ? ` · ${s.assignee_name}` : ''}`;
  return `${s.assignee_name ?? 'Chưa xác định người phụ trách'} · ${PROCESS_ASSIGNEE_TYPE_LABELS[s.assignee_type].toLowerCase()}`;
}

/** Dong phu tung nut tren so do: nguoi phu trach (lan kich hoat gan nhat hoac theo cau hinh) · thoi han */
function nodeSubtitles(graph: ProcessGraph, steps: ProcessInstanceStepWithNames[], roles: Map<string, string>, users: Map<number, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of graph.nodes.filter(isStepNode)) {
    const c = stepConfig(n);
    const last = [...steps].reverse().find((s) => s.node_id === n.id);
    const who = last
      ? (last.assignee_name ?? last.role_name ?? last.assignee_role ?? 'Chưa xác định')
      : c.assignee_type === 'role'
        ? (roles.get(c.assignee_role ?? '') ?? c.assignee_role ?? 'Vai trò')
        : c.assignee_type === 'user'
          ? (users.get(c.assignee_user_id ?? 0) ?? 'Người dùng')
          : PROCESS_ASSIGNEE_TYPE_LABELS[c.assignee_type];
    out[n.id] = `${who} · ${c.duration_days} ngày`;
  }
  return out;
}

function StepActions({ instanceId, step, rejectTarget }: { instanceId: number; step: ProcessInstanceStepWithNames; rejectTarget: string | null }) {
  const endpoint = `/api/processes/${instanceId}/steps/${step.id}`;
  if (step.step_type === 'approval') {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          endpoint={endpoint}
          body={{ action: 'approve' }}
          variant="success"
          promptTitle="Duyệt bước"
          confirmMessage={`Bước “${step.name}” sẽ được duyệt và quy trình chuyển sang bước tiếp theo.`}
          promptMessage="Ý kiến (không bắt buộc)"
          promptField="note"
          confirmLabel="Duyệt"
        >
          ✓ Duyệt
        </ActionButton>
        <ActionButton
          endpoint={endpoint}
          body={{ action: 'reject' }}
          variant="danger"
          promptTitle="Từ chối"
          confirmMessage={rejectTarget ? `Phiếu sẽ quay lại bước “${rejectTarget}” để làm lại; người phụ trách bước đó nhận được lý do từ chối.` : 'Từ chối sẽ kết thúc phiếu quy trình với trạng thái bị từ chối.'}
          promptMessage="Lý do từ chối"
          promptField="note"
          promptRequired
          confirmLabel="Từ chối"
          tone="danger"
        >
          Từ chối
        </ActionButton>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton
        endpoint={endpoint}
        body={{ action: 'complete' }}
        variant="success"
        promptTitle="Hoàn thành bước"
        confirmMessage={`Bước “${step.name}” sẽ được đánh dấu hoàn thành. Bạn có thể ghi chú kết quả thực hiện.`}
        promptMessage="Ghi chú (không bắt buộc)"
        promptField="note"
        confirmLabel="Hoàn thành"
      >
        ✓ Hoàn thành
      </ActionButton>
      {!step.is_required && (
        <ActionButton
          endpoint={endpoint}
          body={{ action: 'skip' }}
          variant="ghost"
          promptTitle="Bỏ qua bước"
          confirmMessage="Bước không bắt buộc này sẽ được bỏ qua và quy trình chuyển sang bước tiếp theo."
          promptMessage="Lý do bỏ qua"
          promptField="note"
          promptRequired
          confirmLabel="Bỏ qua"
          tone="warning"
        >
          Bỏ qua
        </ActionButton>
      )}
    </div>
  );
}

export default async function ProcessInstancePage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('processes');
  const { id } = await params;
  const p = await findOr404(getProcessInstanceDetail(Number(id), user));
  const pct = processProgress(p.finished_steps, p.total_steps);
  const running = p.status === 'in_progress';
  const color = processColor(p.category, p.color);
  const graph = p.graph;
  const [roleOpts, userOpts] = graph ? await Promise.all([roleCodeOptions(), activeUserOptions()]) : [[], []];
  const subtitles = graph
    ? nodeSubtitles(
        graph,
        p.steps,
        new Map(roleOpts.map((r) => [String(r.value), r.label])),
        new Map(userOpts.map((u) => [Number(u.value), u.label.replace(/\s*\(.*\)$/, '')])),
      )
    : {};
  const rejectTargetOf = (s: ProcessInstanceStepWithNames): string | null => {
    const t = graph && s.node_id ? nextNodeId(graph, s.node_id, 'rejected') : null;
    const n = t ? graph?.nodes.find((x) => x.id === t) : null;
    return n && isStepNode(n) ? n.data.name : null;
  };

  return (
    <>
      <PageHeader
        title={p.title}
        description={`#${p.id} · ${p.template_name} · khởi tạo ${formatDateTime(p.started_at)}${p.requester_name ? ` bởi ${p.requester_name}` : ''}`}
        breadcrumbs={[{ label: 'Quy trình', href: '/processes' }, { label: `#${p.id}` }]}
        actions={
          <>
            <ProcessStatusBadge status={p.status} />
            <ActionMenu
              variant="button"
              label="Thao tác"
              items={[
                !!p.template_id && p.permissions.can_delete && { kind: 'link', label: 'Sửa mẫu quy trình', icon: 'edit', href: `/processes/templates/${p.template_id}/edit` },
                p.permissions.can_cancel && {
                  kind: 'action',
                  label: 'Hủy phiếu',
                  icon: 'close',
                  danger: true,
                  endpoint: `/api/processes/${p.id}/cancel`,
                  method: 'POST',
                  tone: 'danger',
                  promptTitle: 'Hủy phiếu quy trình',
                  confirmMessage: 'Phiếu sẽ dừng lại ở bước hiện tại và không thể tiếp tục.',
                  promptMessage: 'Lý do hủy',
                  promptField: 'reason',
                  promptRequired: true,
                  confirmLabel: 'Hủy phiếu',
                },
                { kind: 'separator' },
                p.permissions.can_delete && {
                  kind: 'delete',
                  endpoint: `/api/processes/${p.id}`,
                  redirectTo: '/processes',
                  confirmTitle: 'Xóa phiếu quy trình',
                  confirmMessage: `Phiếu “${p.title}” cùng toàn bộ lịch sử xử lý các bước sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
                },
              ]}
            />
          </>
        }
      />

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-64 flex-1">
            <ProgressBar value={pct} tone={p.status === 'completed' ? 'green' : p.status === 'rejected' ? 'red' : p.status === 'cancelled' ? 'yellow' : 'brand'} />
          </div>
          <span className="text-sm text-slate-600">
            Đã xong <strong>{p.finished_steps}</strong>/{p.total_steps} bước
          </span>
          {p.due_date && (
            <span className="text-sm text-slate-600">
              Hạn dự kiến: <DueText due={p.due_date} active={running} />
            </span>
          )}
        </div>
        {p.status === 'cancelled' && p.cancel_reason && (
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Đã hủy lúc {formatDateTime(p.cancelled_at)} · Lý do: {p.cancel_reason}
          </p>
        )}
      </Card>

      {graph && (
        <Card title="Sơ đồ quy trình" className="mb-6">
          <ProcessGraphView
            graph={graph}
            steps={p.steps.map((s) => ({ node_id: s.node_id, sort_order: s.sort_order, status: s.status }))}
            endNodeId={p.end_node_id}
            subtitles={subtitles}
          />
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Lịch sử xử lý" className="lg:col-span-2">
          <ol className="relative">
            {p.steps.map((s, idx) => {
              const dot = DOT[s.status];
              const active = s.status === 'in_progress' && running;
              const last = idx === p.steps.length - 1;
              return (
                <li key={s.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {!last && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-slate-200" aria-hidden="true" />}
                  <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-4 ${dot.cls}`}>
                    {dot.mark || s.sort_order}
                  </span>
                  <div className={`min-w-0 flex-1 rounded-xl border p-4 ${active ? 'border-brand-300 bg-brand-50/40' : 'border-slate-200'}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className={`font-medium ${s.status === 'pending' ? 'text-slate-500' : 'text-slate-800'}`}>{s.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge tone={s.step_type === 'approval' ? 'purple' : 'gray'}>{PROCESS_STEP_TYPE_LABELS[s.step_type]}</Badge>
                          {!s.is_required && <Badge tone="yellow">Không bắt buộc</Badge>}
                          <span className="text-xs text-slate-400">{s.duration_days} ngày</span>
                        </div>
                      </div>
                      <StepStatusBadge status={s.status} />
                    </div>
                    {s.description && <p className="mt-2 text-sm whitespace-pre-line text-slate-600">{s.description}</p>}
                    {s.checklist && (
                      <ul className="mt-2 space-y-1 text-sm text-slate-600">
                        {s.checklist
                          .split('\n')
                          .map((x) => x.trim())
                          .filter(Boolean)
                          .map((x, i) => (
                            <li key={i} className="flex gap-2">
                              <span className={s.status === 'done' ? 'text-emerald-500' : 'text-slate-300'}>{s.status === 'done' ? '✓' : '○'}</span>
                              {x}
                            </li>
                          ))}
                      </ul>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <PersonAvatar name={s.assignee_name} url={s.assignee_avatar} size={26} />
                        <span className="truncate text-slate-600">{assigneeLine(s)}</span>
                      </span>
                      <span className="text-slate-500">
                        Hạn: <DueText due={s.due_date} active={active} />
                      </span>
                    </div>
                    {s.completed_at && (
                      <p className="mt-2 text-xs text-slate-500">
                        {s.status === 'rejected' ? 'Từ chối' : s.status === 'skipped' ? 'Bỏ qua' : s.step_type === 'approval' ? 'Duyệt' : 'Hoàn thành'} bởi{' '}
                        <strong className="font-medium text-slate-700">{s.completed_by_name ?? '—'}</strong> lúc {formatDateTime(s.completed_at)}
                      </p>
                    )}
                    {s.note && <p className={`mt-1 text-sm italic ${s.status === 'rejected' ? 'text-red-700' : 'text-slate-600'}`}>“{s.note}”</p>}
                    {active && p.permissions.can_act && (
                      <div className="mt-3 border-t border-slate-200 pt-3">
                        <StepActions instanceId={p.id} step={s} rejectTarget={rejectTargetOf(s)} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>

        <Card title="Thông tin">
          <dl className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Quy trình</dt>
              <dd className="text-right font-medium" style={{ color }}>
                {p.template_name}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Nhóm</dt>
              <dd>
                <CategoryBadge category={p.category} color={p.color} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Trạng thái</dt>
              <dd>
                <ProcessStatusBadge status={p.status} />
              </dd>
            </div>
            <div>
              <dt className="mb-1.5 text-slate-500">Nhân viên liên quan</dt>
              <dd className="flex items-center gap-2">
                {p.subject_employee_id ? (
                  <>
                    <PersonAvatar name={p.subject_name} size={30} />
                    <span className="min-w-0">
                      <Link href={`/employees/${p.subject_employee_id}`} className="block truncate font-medium text-slate-800 hover:text-brand-700">
                        {p.subject_name}
                      </Link>
                      <span className="block truncate text-xs text-slate-500">
                        {p.subject_code}
                        {p.subject_department ? ` · ${p.subject_department}` : ''}
                      </span>
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400">Không có</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="mb-1.5 text-slate-500">Người khởi tạo</dt>
              <dd className="flex items-center gap-2">
                <PersonAvatar name={p.requester_name} size={30} />
                <span className="font-medium text-slate-800">{p.requester_name ?? '—'}</span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Bắt đầu</dt>
              <dd className="text-slate-800">{formatDate(p.started_at)}</dd>
            </div>
            {p.completed_at && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">{p.status === 'rejected' ? 'Kết thúc' : 'Hoàn thành'}</dt>
                <dd className="text-slate-800">{formatDateTime(p.completed_at)}</dd>
              </div>
            )}
            {p.note && (
              <div>
                <dt className="mb-1 text-slate-500">Ghi chú</dt>
                <dd className="whitespace-pre-line text-slate-700">{p.note}</dd>
              </div>
            )}
          </dl>
        </Card>
      </div>
    </>
  );
}
