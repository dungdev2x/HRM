import { Card } from '@/components/ui/Card';
import { formatDateTime } from '@/lib/format';
import type { ApprovalTrail, ApprovalTrailStep, TrailStepStatus } from '@/types/approval';

const STATUS_STYLE: Record<TrailStepStatus, { dot: string; label: string; text: string }> = {
  approved: { dot: 'bg-emerald-500 ring-emerald-100', label: 'Đã duyệt', text: 'text-emerald-700' },
  rejected: { dot: 'bg-red-500 ring-red-100', label: 'Từ chối', text: 'text-red-700' },
  skipped: { dot: 'bg-slate-300 ring-slate-100', label: 'Bỏ qua', text: 'text-slate-500' },
  current: { dot: 'bg-amber-400 ring-amber-100 animate-pulse', label: 'Đang chờ duyệt', text: 'text-amber-700' },
  waiting: { dot: 'bg-white ring-slate-200 border border-slate-300', label: 'Chưa tới', text: 'text-slate-400' },
  cancelled: { dot: 'bg-slate-200 ring-slate-100', label: 'Đã hủy', text: 'text-slate-400' },
};

function StepRow({ step, last }: { step: ApprovalTrailStep; last: boolean }) {
  const st = STATUS_STYLE[step.status];
  return (
    <li className="relative flex gap-3 pb-5">
      {!last && <span className="absolute top-4 left-[7px] h-full w-px bg-slate-200" aria-hidden="true" />}
      <span className={`relative mt-1 h-4 w-4 shrink-0 rounded-full ring-4 ${st.dot}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-slate-800">
          Bước {step.step_order}: {step.name} <span className={`ml-1 text-xs font-normal ${st.text}`}>· {st.label}</span>
        </p>
        {step.acted_by_name ? (
          <p className="text-xs text-slate-500">
            {step.acted_by_name}
            {step.on_behalf_of_name && <> (thay {step.on_behalf_of_name})</>}
            {step.acted_at && <> · {formatDateTime(step.acted_at)}</>}
          </p>
        ) : (
          step.approver_names.length > 0 &&
          step.status !== 'skipped' && <p className="text-xs text-slate-500">Người duyệt: {step.approver_names.join(', ')}</p>
        )}
        {step.comment && <p className="mt-1 rounded bg-slate-50 px-2 py-1 text-xs text-slate-600">{step.comment}</p>}
      </div>
    </li>
  );
}

/** Dong thoi gian cac buoc duyet cua 1 don */
export function ApprovalTimeline({ trail, title = 'Tiến trình duyệt' }: { trail: ApprovalTrail; title?: string }) {
  return (
    <Card title={title}>
      <div data-tour="approval-timeline">
        {trail.steps.length === 0 ? (
          <p className="text-sm text-slate-400">Đơn chưa có tiến trình duyệt.</p>
        ) : (
          <>
            {trail.request?.workflow_name && <p className="mb-3 text-xs text-slate-500">Luồng: {trail.request.workflow_name}</p>}
            <ol>
              {trail.steps.map((s, i) => (
                <StepRow key={s.step_order} step={s} last={i === trail.steps.length - 1} />
              ))}
            </ol>
          </>
        )}
      </div>
    </Card>
  );
}
