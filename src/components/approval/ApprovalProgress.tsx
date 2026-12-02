import type { ApprovalProgress as Progress } from '@/types/approval';

/**
 * Cot "Tiến trình" trong danh sach don: "Bước 1/2 · Quản lý trực tiếp".
 * Chi hien voi don dang cho duyet co nhieu buoc; don da ket thuc khong hien gi.
 */
export function ApprovalProgress({ progress }: { progress: Progress | undefined }) {
  if (!progress || progress.status !== 'pending') return <span className="text-slate-300">—</span>;
  return (
    <span className="inline-flex flex-col text-xs leading-tight" title={`Bước ${progress.current_step}/${progress.total_steps}: ${progress.step_name ?? ''}`}>
      <span className="font-medium text-amber-700">
        Bước {progress.current_step}/{progress.total_steps}
      </span>
      {progress.step_name && <span className="text-slate-500">chờ {progress.step_name}</span>}
      {progress.approval_mode === 'all' && progress.approver_count ? (
        <span className="text-slate-400">
          {progress.approved_count ?? 0}/{progress.approver_count} người đã duyệt
        </span>
      ) : null}
    </span>
  );
}
