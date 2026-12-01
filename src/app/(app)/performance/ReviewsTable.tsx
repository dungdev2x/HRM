import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { formatNumber } from '@/lib/format';
import {
  PERFORMANCE_RATING_LABELS,
  REVIEW_STATUS_LABELS,
  type PerformanceRating,
  type PerformanceReviewWithNames,
} from '@/types';

const RATING_TONES: Record<PerformanceRating, 'green' | 'blue' | 'yellow' | 'orange' | 'red'> = {
  A: 'green',
  B: 'blue',
  C: 'yellow',
  D: 'orange',
  E: 'red',
};

/** Bang phieu danh gia dung chung */
export function ReviewsTable({ rows, showCycle = false, emptyText }: { rows: PerformanceReviewWithNames[]; showCycle?: boolean; emptyText?: string }) {
  const columns: Column<PerformanceReviewWithNames>[] = [
    ...(showCycle ? [{ key: 'cycle_name', header: 'Kỳ đánh giá' } satisfies Column<PerformanceReviewWithNames>] : []),
    {
      key: 'employee_name',
      header: 'Nhân viên',
      render: (r) => (
        <div>
          <Link href={`/performance/reviews/${r.id}`} className="font-medium text-brand-700 hover:underline">
            {r.employee_name}
          </Link>
          <p className="text-xs text-slate-500">
            {r.employee_code}
            {r.department_name ? ` · ${r.department_name}` : ''}
          </p>
        </div>
      ),
    },
    { key: 'reviewer_name', header: 'Người đánh giá' },
    { key: 'self_score', header: 'Tự ĐG', align: 'right', render: (r) => formatNumber(r.self_score) },
    { key: 'manager_score', header: 'Quản lý', align: 'right', render: (r) => formatNumber(r.manager_score) },
    { key: 'final_score', header: 'Tổng kết', align: 'right', render: (r) => <strong>{formatNumber(r.final_score)}</strong> },
    {
      key: 'rating',
      header: 'Xếp loại',
      render: (r) => <StatusBadge value={r.rating} labels={PERFORMANCE_RATING_LABELS} tones={RATING_TONES} />,
    },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge value={r.status} labels={REVIEW_STATUS_LABELS} tones={{ self_assessed: 'blue', manager_reviewed: 'purple' }} /> },
  ];
  return <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} emptyText={emptyText ?? 'Chưa có phiếu đánh giá'} />;
}
