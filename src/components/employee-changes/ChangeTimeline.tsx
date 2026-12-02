import { ActionMenu } from '@/components/ui/ActionMenu';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/misc';
import { daysBetween } from '@/lib/effective-dated';
import { formatDate } from '@/lib/format';
import type { TimelineItem } from '@/types/employee-change';

export interface ChangeTimelineProps {
  employeeId: number;
  items: TimelineItem[];
  today: string;
  canManage: boolean;
}

function countdown(days: number): string {
  if (days <= 0) return 'Đã đến hạn, chờ hệ thống áp dụng';
  if (days === 1) return 'Còn 1 ngày';
  if (days < 60) return `Còn ${days} ngày`;
  return `Còn khoảng ${Math.round(days / 30)} tháng`;
}

function Item({ item, employeeId, today, canManage }: { item: TimelineItem; employeeId: number; today: string; canManage: boolean }) {
  const scheduled = item.status === 'scheduled';
  const cancelled = item.status === 'cancelled';
  const dot = scheduled
    ? 'border-amber-400 bg-white ring-amber-100'
    : cancelled
      ? 'border-slate-300 bg-slate-100 ring-slate-50'
      : 'border-brand-600 bg-brand-600 ring-brand-100';

  return (
    <li className="relative pb-6 pl-8 last:pb-0">
      <span className={`absolute top-1.5 left-0 h-3.5 w-3.5 rounded-full border-2 ring-4 ${dot}`} aria-hidden="true" />
      <div
        className={`rounded-lg border p-4 ${scheduled ? 'border-dashed border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-white'} ${cancelled ? 'opacity-60' : ''}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-sm font-semibold text-slate-900 ${cancelled ? 'line-through' : ''}`}>{formatDate(item.effective_date)}</span>
            <Badge tone={item.tone}>{item.type_label}</Badge>
            {scheduled && (
              <>
                <Badge tone="yellow">Hiệu lực từ {formatDate(item.effective_date)}</Badge>
                <span className="text-xs font-medium text-amber-700">{countdown(daysBetween(today, item.effective_date))}</span>
              </>
            )}
            {cancelled && <Badge tone="gray">Đã hủy</Badge>}
          </div>
          {scheduled && canManage && item.source === 'decision' && (
            <ActionMenu
              items={[
                {
                  kind: 'action',
                  label: 'Hủy quyết định',
                  icon: 'close',
                  danger: true,
                  endpoint: `/api/employees/${employeeId}/changes/${item.id}/cancel`,
                  method: 'POST',
                  confirmTitle: 'Hủy quyết định',
                  confirmMessage: `Quyết định ${item.type_label.toLowerCase()} hiệu lực từ ${formatDate(item.effective_date)} sẽ không được áp dụng. Thao tác này không thể hoàn tác.`,
                  promptMessage: 'Lý do hủy (không bắt buộc)',
                  promptField: 'cancel_reason',
                  confirmLabel: 'Hủy quyết định',
                },
              ]}
            />
          )}
        </div>

        {item.changes.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {item.changes.map((c) => (
              <li key={c.field} className="flex flex-wrap gap-x-1.5">
                <span className="text-slate-500">{c.label}:</span>
                {c.from && <span className="text-slate-500 line-through decoration-slate-300">{c.from}</span>}
                {c.from && <span className="text-slate-400" aria-hidden="true">→</span>}
                <span className="font-medium text-slate-900">{c.to}</span>
              </li>
            ))}
          </ul>
        )}
        {item.changes.length === 0 && !item.salary_hidden && <p className="mt-2 text-sm text-slate-500">Không có thay đổi trên các trường được theo dõi.</p>}
        {item.salary_hidden && <p className="mt-2 text-xs text-slate-400">Có điều chỉnh lương (ẩn theo phân quyền).</p>}

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          {item.decision_no && <span>Số QĐ: {item.decision_no}</span>}
          {item.decision_date && <span>Ngày ký: {formatDate(item.decision_date)}</span>}
          {item.created_by_name && <span>Người lập: {item.created_by_name}</span>}
          {item.source === 'history' && <span>Ghi nhận quá trình công tác</span>}
          {item.attachment_url && (
            <a href={item.attachment_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
              Văn bản quyết định
            </a>
          )}
        </div>
        {item.note && <p className="mt-2 text-sm text-slate-600">{item.note}</p>}
        {cancelled && item.cancel_reason && <p className="mt-1 text-xs text-slate-500">Lý do hủy: {item.cancel_reason}</p>}
      </div>
    </li>
  );
}

/** Dong thoi gian doc: quyet dinh sap hieu luc o tren, moc "Hom nay", roi qua trinh da qua */
export function ChangeTimeline({ employeeId, items, today, canManage }: ChangeTimelineProps) {
  if (items.length === 0) {
    return <EmptyState title="Chưa có quá trình công tác" description="Quyết định thăng chức, điều chuyển, điều chỉnh lương sẽ hiển thị tại đây" />;
  }
  const upcoming = items.filter((i) => i.effective_date > today);
  const past = items.filter((i) => i.effective_date <= today);
  return (
    <div className="relative">
      <span className="absolute top-2 bottom-2 left-[6px] w-px bg-slate-200" aria-hidden="true" />
      {upcoming.length > 0 && (
        <ol>
          {upcoming.map((item) => (
            <Item key={item.key} item={item} employeeId={employeeId} today={today} canManage={canManage} />
          ))}
        </ol>
      )}
      <div className="relative my-5 flex items-center gap-3 pl-8">
        <span className="absolute left-0 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100" aria-hidden="true" />
        <span className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">Hôm nay · {formatDate(today)}</span>
        <span className="h-px flex-1 bg-emerald-100" aria-hidden="true" />
      </div>
      {past.length > 0 ? (
        <ol>
          {past.map((item) => (
            <Item key={item.key} item={item} employeeId={employeeId} today={today} canManage={canManage} />
          ))}
        </ol>
      ) : (
        <p className="pl-8 text-sm text-slate-500">Chưa có thay đổi nào đã hiệu lực.</p>
      )}
    </div>
  );
}
